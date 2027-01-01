import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createSeriesListItem } from '@/entities/series/testing/create-series-list-item';
import type { SeriesListItemResponse } from '@/shared/api/generated';
import { OrganizationSeriesList } from '@/views/organization-detail/ui/organization-series-list';

const EMPTY_TITLE = '아직 시리즈가 없어요';
const LOAD_ERROR_TITLE = '시리즈를 불러오지 못했어요.';

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const respondWithSeries = (series: SeriesListItemResponse[]) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, data: series, message: 'OK' }),
  }) as unknown as Response;

const respondWithFailure = () =>
  ({ ok: false, status: 500, json: async () => ({ status: 998, data: null, message: '실패' }) }) as unknown as Response;

const renderSeriesList = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OrganizationSeriesList organizationId="org-1" />
    </QueryClientProvider>,
  );

describe('조직 시리즈 목록', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('시리즈 목록 재시도 중에는 한 번만 요청하고 다시 실패해도 같은 버튼에 초점이 남는다', async () => {
    const user = userEvent.setup();
    const retry = Promise.withResolvers<Response>();
    fetchMock.mockResolvedValueOnce(respondWithFailure()).mockReturnValueOnce(retry.promise);
    renderSeriesList();
    const button = await screen.findByRole('button', { name: '다시 시도' });
    button.focus();
    await user.keyboard('{Enter}{Enter}');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await act(async () => retry.resolve(respondWithFailure()));
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
    expect(screen.getByRole('button', { name: '다시 시도' })).toBe(button);
    expect(button).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('시리즈의 제목과 글 수를 받은 순서대로 보인다', async () => {
    fetchMock.mockResolvedValue(
      respondWithSeries([
        createSeriesListItem({ id: 'series-1', title: '운영 DB 일지', postCount: 2 }),
        createSeriesListItem({ id: 'series-2', title: 'JVM 혼자 공부하기', postCount: 0 }),
      ]),
    );
    renderSeriesList();

    const tiles = await screen.findAllByRole('listitem');
    expect(screen.getByRole('list', { name: '조직 시리즈' })).toBeInTheDocument();
    expect(tiles.map((tile) => tile.textContent)).toEqual(['운영 DB 일지2편', 'JVM 혼자 공부하기0편']);
  });

  it('시리즈가 하나도 없으면 없다고 안내한다', async () => {
    fetchMock.mockResolvedValue(respondWithSeries([]));
    renderSeriesList();

    expect(await screen.findByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '조직 시리즈' })).not.toBeInTheDocument();
  });

  it('시리즈를 불러오지 못하면 실패했다고 알리고, 다시 시도를 누르면 다시 읽어 보인다', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(respondWithFailure());
    fetchMock.mockResolvedValueOnce(respondWithSeries([createSeriesListItem({ title: '운영 DB 일지' })]));
    renderSeriesList();

    expect(await screen.findByText(LOAD_ERROR_TITLE)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByText('운영 DB 일지')).toBeInTheDocument();
    expect(screen.queryByText(LOAD_ERROR_TITLE)).not.toBeInTheDocument();
  });
});
