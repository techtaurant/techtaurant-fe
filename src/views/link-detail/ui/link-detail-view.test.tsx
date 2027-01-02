import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';

import { createLinkDetail } from '@/entities/link/testing/create-link-detail';
import { LinkDetailView } from '@/views/link-detail/ui/link-detail-view';

const originalFetch = global.fetch;
const fetchLink = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
const pending = createLinkDetail({ title: 'release.html', previewStatus: 'PENDING', summary: '' });
const notice = '제목과 미리보기는 등록 직후 자동으로 채워져요';

const response = (data = pending, status = 200) =>
  ({
    status,
    ok: status === 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data: status === 200 ? data : null }),
  }) as Response;

const openDetail = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <LinkDetailView linkId={pending.id} />
    </QueryClientProvider>,
  );
};
const passTime = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = fetchLink.mockReset();
});

afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
});

it('2초 뒤 제목과 설명을 받으면 미리보기 안내를 지우고 다시 읽지 않는다', async () => {
  const completed = createLinkDetail({ previewStatus: 'COMPLETED' });
  fetchLink.mockResolvedValueOnce(response()).mockResolvedValue(response(completed));
  openDetail();

  await passTime(1999);
  expect(screen.getByText(notice)).toBeVisible();
  expect(fetchLink).toHaveBeenCalledTimes(1);
  await passTime(2);
  expect(screen.queryByText(notice)).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: completed.title })).toBeVisible();
  expect(screen.getByText(completed.summary)).toBeVisible();
  await passTime(10000);
  expect(fetchLink).toHaveBeenCalledTimes(2);
});

it('미리보기가 계속 준비 중이어도 화면을 연 지 30초 뒤에는 다시 읽지 않는다', async () => {
  fetchLink.mockResolvedValue(response());
  openDetail();

  await passTime(29999);
  expect(screen.getByText(notice)).toBeVisible();
  expect(fetchLink).toHaveBeenCalledTimes(15);
  await passTime(1);
  const before = fetchLink.mock.calls.length;
  await passTime(10000);
  expect(fetchLink).toHaveBeenCalledTimes(before);
});

it('서버 오류면 다시 시도할 수 있고 다시 읽어 없는 링크로 확인된 경우에만 검색을 권한다', async () => {
  fetchLink.mockResolvedValueOnce(response(undefined, 500)).mockResolvedValue(response(undefined, 404));
  openDetail();

  await passTime(1);
  expect(screen.getByText('링크를 불러오지 못했어요.')).toBeVisible();
  expect(screen.queryByText('링크를 찾을 수 없어요')).not.toBeInTheDocument();
  act(() => screen.getByRole('button', { name: '다시 시도' }).click());
  await passTime(1);
  expect(screen.getByText('링크를 찾을 수 없어요')).toBeVisible();
  expect(screen.getByRole('link', { name: '링크 검색' })).toHaveAttribute('href', '/search?tab=links');
  expect(screen.queryByText('링크를 불러오지 못했어요.')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
});

it('미리보기 재조회가 한 번 실패해도 원문을 열 수 있고 다음 조회에서 완성된 내용을 보여 준다', async () => {
  const completed = createLinkDetail();
  fetchLink
    .mockResolvedValueOnce(response())
    .mockResolvedValueOnce(response(undefined, 500))
    .mockResolvedValue(response(completed));
  openDetail();

  await passTime(2002);
  expect(fetchLink).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('heading', { name: pending.title })).toBeVisible();
  expect(screen.getByRole('link', { name: /원문 열기/ })).toHaveAttribute('href', pending.url);
  expect(screen.queryByText('링크를 불러오지 못했어요.')).not.toBeInTheDocument();

  await passTime(2000);
  expect(screen.getByRole('heading', { name: completed.title })).toBeVisible();
  expect(screen.getByText(completed.summary)).toBeVisible();
  await passTime(36000);
  expect(fetchLink).toHaveBeenCalledTimes(3);
});
