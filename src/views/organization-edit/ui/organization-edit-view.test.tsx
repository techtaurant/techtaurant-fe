import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMessageRepliesQueryKey, getMessagesQueryKey } from '@/entities/message';
import { getOrganizationQueryKey, getUserOrganizationsQueryKey } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getPostDetailQueryKey, getPostLinesQueryKey } from '@/entities/post-detail';
import { getPostListQueryKey } from '@/entities/post-list';
import {
  getSearchOrganizationListQueryKey,
  getSearchPostListQueryKey,
  getSearchSummaryQueryKey,
} from '@/entities/search';
import { getMeQueryKey } from '@/entities/user';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
import { OrganizationEditView } from '@/views/organization-edit/ui/organization-edit-view';

const mockReplace = jest.fn();
const mockNotFound = jest.fn(() => null);
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: mockReplace }), notFound: () => mockNotFound() }));

const admin = createOrganization({ viewerRole: 'ADMIN', description: '처음 소개' });
const { id } = admin;
const key = getOrganizationQueryKey(id);
const taken = '이미 사용 중인 이름이에요';
const reply = (status: number, data?: unknown, code = status) => {
  const response = {
    ok: status < 400,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: code, data, message: '' }),
    clone: () => response,
  };
  return response as unknown as Response;
};

function openForm(organization = admin) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
  client.setQueryData(key, { data: organization });
  const patches: unknown[] = [];
  const update = jest.fn(async () => reply(200));
  const read = jest.fn(() => reply(200, organization));
  const refresh = jest.fn(() => reply(401));
  const checks: URLSearchParams[] = [];
  const uploads: unknown[] = [];
  const put = jest.fn(async (_file: BodyInit | null | undefined) => reply(200));
  global.fetch = jest.fn(async (url, options) => {
    const { pathname, searchParams } = new URL(String(url));
    if (pathname === '/api/attachments/presigned-url' && options?.method === 'POST') {
      uploads.push(JSON.parse(String(options.body)));
      return reply(200, { presignedUrl: 'https://uploads.example/file', attachmentId: 'new-logo' });
    }
    if (String(url) === 'https://uploads.example/file' && options?.method === 'PUT') return put(options.body);
    if (pathname === '/open-api/auth/refresh') return refresh();
    if (pathname === `/open-api/organizations/${id}`) return read();
    if (pathname === '/api/organizations/name-availability') {
      checks.push(searchParams);
      return reply(200, { isAvailable: searchParams.get('excludeOrganizationId') === id });
    }
    if (pathname === `/api/organizations/${id}` && options?.method === 'PATCH') {
      patches.push(JSON.parse(String(options.body)));
      return update();
    }
    throw new Error(pathname);
  });
  render(
    <QueryClientProvider client={client}>
      <OrganizationEditView organizationId={id} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { client, patches, read, update, refresh, checks, uploads, put };
}

const fields = () => ({
  name: screen.getByRole('textbox', { name: '이름' }),
  bio: screen.getByRole('textbox', { name: '소개' }),
  toggle: screen.getByRole('switch', { name: '가입 요청 받기' }),
  save: screen.getByRole('button', { name: '저장' }),
});
const change = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const expectDenied = () => {
  expect(screen.getByText('조직 관리자만 고칠 수 있어요')).toBeVisible();
  expect(screen.getByRole('link', { name: '조직 화면으로 가기' })).toHaveAttribute('href', `/orgs/${id}`);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('button', { name: '저장' })).toBeNull();
};

describe('조직 수정 화면', () => {
  const originalFetch = global.fetch;
  beforeEach(() => {
    stubViewportWidth(390);
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
    jest.clearAllMocks();
    URL.createObjectURL = jest.fn(() => 'blob:preview');
    URL.revokeObjectURL = jest.fn();
  });
  afterEach(() => {
    toast.dismiss();
    global.fetch = originalFetch;
  });

  it.each(['MEMBER', null] as const)('역할이 %s이면 안내와 돌아갈 길만 보인다', (viewerRole) => {
    openForm(createOrganization({ viewerRole }));
    expectDenied();
  });

  it('처음 값을 보여 주고 소개만 고치면 소개만 한 번 저장한다', async () => {
    const { update, patches } = openForm();
    const pending = Promise.withResolvers<Response>();
    update.mockReturnValue(pending.promise);
    const { name, bio, toggle, save } = fields();
    expect(name).toHaveValue(admin.name);
    expect(bio).toHaveValue(admin.description);
    expect(toggle).toBeChecked();
    expect(save).toBeDisabled();
    expect(screen.getByRole('link', { name: '취소' })).toHaveAttribute('href', `/orgs/${id}`);

    change(bio, '');
    fireEvent.click(save);
    fireEvent.click(save);
    for (const input of [name, bio, save]) expect(input).toBeDisabled();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(screen.getByRole('button', { name: '취소' })).toBeDisabled();
    pending.resolve(reply(200));

    expect(await screen.findByText('조직 정보를 저장했어요')).toBeVisible();
    expect(mockReplace).toHaveBeenCalledWith(`/orgs/${id}`);
    expect(patches).toEqual([{ description: '' }]);
    expect(save).toBeDisabled();
  });

  it('다른 관리자가 이름을 고쳐도 처음 값과 입력을 유지하고 소개만 보낸다', async () => {
    const { client, patches } = openForm();
    const { name, bio, save } = fields();
    change(bio, '새 소개');
    await act(async () => {
      client.setQueryData(key, { data: { ...admin, name: '남이 바꾼 이름' } });
    });
    expect(name).toHaveValue(admin.name);
    expect(bio).toHaveValue('새 소개');
    fireEvent.click(save);
    await waitFor(() => expect(patches).toEqual([{ description: '새 소개' }]));
  });

  it('지웠다가 지금 이름으로 돌아오면 이 조직을 빼고 확인한다', async () => {
    const { checks } = openForm();
    const { name, save } = fields();
    change(name, '');
    change(name, admin.name);
    await waitFor(() => expect(checks.at(-1)?.get('name')).toBe(admin.name));
    expect(checks.at(-1)?.get('excludeOrganizationId')).toBe(id);
    expect(screen.queryByText(taken)).toBeNull();
    expect(save).toBeDisabled();
  });

  it('이름을 저장하면 조직과 다른 멤버의 소속, 검색의 조직과 글을 다시 읽는다', async () => {
    const { client, patches, read } = openForm();
    const keyword = '길드';
    const keys = [
      getUserOrganizationsQueryKey('other'),
      getSearchSummaryQueryKey(keyword),
      getSearchOrganizationListQueryKey({ keyword }),
      getSearchPostListQueryKey({ keyword }),
    ];
    const lists = keys.map(() => jest.fn(async () => admin.name));
    await Promise.all(keys.map((queryKey, i) => client.fetchQuery({ queryKey, queryFn: lists[i] })));
    const { name, save } = fields();
    change(name, ' 새 길드 ');
    fireEvent.click(save);
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(patches).toEqual([{ name: '새 길드' }]);
    expect(read).toHaveBeenCalledTimes(1);
    for (const list of lists) expect(list).toHaveBeenCalledTimes(2);
  });

  it.each(['이름을', '로고를'])('%s 저장한 뒤 방 대화와 글을 다시 열면 새 조직 정보가 보인다', async (field) => {
    const initial = { ...admin, logoUrl: '/old.png' };
    const { client, update } = openForm(initial);
    const saved = field === '이름을' ? { ...initial, name: '새 길드' } : { ...initial, logoUrl: '' };
    let organization = initial;
    update.mockImplementation(async () => {
      organization = saved;
      return reply(200);
    });
    // 방 대화 훅은 통합 브랜치에만 있어 같은 키로 조회한다.
    const keys = [
      [...getMessagesQueryKey(), 'room', 'room-id', undefined],
      getMessageRepliesQueryKey('root', 'reply'),
      getPostDetailQueryKey('post-id'),
      getPostListQueryKey({ authorId: 'author' }),
      [...getPostListQueryKey(), 'categories', ['category-id']],
    ];
    const open = (queryKey: readonly unknown[]) => client.fetchQuery({ queryKey, queryFn: async () => organization });
    const lines = { queryKey: getPostLinesQueryKey('post-id'), queryFn: jest.fn(async () => ['첫 줄']) };
    expect(await Promise.all(keys.map(open))).toEqual(keys.map(() => initial));
    await client.fetchQuery(lines);

    if (field === '이름을') change(fields().name, saved.name);
    else fireEvent.click(screen.getByRole('button', { name: '로고 지우기' }));
    fireEvent.click(fields().save);
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());

    expect(await Promise.all(keys.map(open))).toEqual(keys.map(() => saved));
    await client.fetchQuery(lines);
    expect(lines.queryFn).toHaveBeenCalledTimes(1);
  });

  it('로고를 키보드로 지우면 로고 바꾸기 버튼에 초점이 간다', async () => {
    const user = userEvent.setup();
    openForm({ ...admin, logoUrl: '/old.png' });
    const remove = screen.getByRole('button', { name: '로고 지우기' });
    remove.focus();

    await user.keyboard('{Enter}');

    expect(remove).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '로고 바꾸기' })).toHaveFocus();
  });

  it('403이면 조직을 다시 읽고 관리자 권한이 사라진 것을 알린다', async () => {
    const { update, read } = openForm();
    update.mockResolvedValue(reply(403, null, 9003));
    read.mockReturnValue(reply(200, createOrganization({ viewerRole: 'MEMBER' })));
    const { bio, save } = fields();
    change(bio, '다른 소개');
    fireEvent.click(save);
    await waitFor(expectDenied);
    expect(read).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('저장할 조직이 없어지면 없는 조직 화면으로 보낸다', async () => {
    const { update } = openForm();
    update.mockResolvedValue(reply(404, null, 9001));
    const { toggle, save } = fields();
    fireEvent.click(toggle);
    fireEvent.click(save);
    await waitFor(() => expect(mockNotFound).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it.each([
    [409, 9002],
    [401, 3008],
    [500, 998],
  ])('저장 실패 %i이면 이유를 알리고 입력을 남긴다', async (status, code) => {
    const { update, refresh, patches } = openForm();
    update.mockResolvedValue(reply(status, null, code));
    const { name, bio, toggle, save } = fields();
    change(name, '새 이름');
    change(bio, '새 소개');
    fireEvent.click(toggle);
    fireEvent.click(save);

    if (status === 409) {
      expect(await screen.findByText(taken)).toBeVisible();
      expect(name).toHaveFocus();
      expect(save).toBeDisabled();
    } else {
      expect(await screen.findByText('조직 정보를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
      expect(save).toBeEnabled();
    }
    expect(refresh).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
    expect(patches).toEqual([{ name: '새 이름', description: '새 소개', isAcceptingJoinRequests: false }]);
    expect(name).toHaveValue('새 이름');
    expect(bio).toHaveValue('새 소개');
    expect(toggle).not.toBeChecked();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('로고 파일은 저장할 때 한 번 올리고 완료된 첨부 ID만 보낸다', async () => {
    const { patches, uploads, put, read, client } = openForm();
    const upload = Promise.withResolvers<Response>();
    put.mockReturnValue(upload.promise);
    const membership = jest.fn(async () => admin);
    await client.fetchQuery({ queryKey: getUserOrganizationsQueryKey('other'), queryFn: membership });
    const { save } = fields();
    const file = new File(['logo'], 'logo.webp', { type: 'image/webp' });
    const input = screen.getByLabelText('로고 파일');
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByRole('img', { name: '조직 로고' })).toHaveAttribute('src', 'blob:preview');
    expect(uploads).toEqual([]);
    expect(put).not.toHaveBeenCalled();

    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(put).toHaveBeenCalledWith(file));
    expect(uploads).toEqual([
      { fileName: file.name, fileSize: file.size, contentType: file.type, referenceType: 'ORGANIZATION' },
    ]);
    expect(input).toBeDisabled();
    for (const name of ['로고 바꾸기', '로고 지우기', '저장'])
      expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(patches).toEqual([]);
    upload.resolve(reply(200));

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(patches).toEqual([{ logoAttachmentId: 'new-logo' }]);
    expect(put).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    expect(membership).toHaveBeenCalledTimes(2);
  });

  it('로고 지우기는 첫 글자를 보이고 파일 없이 빈 문자열만 보낸다', async () => {
    const { patches, uploads } = openForm({ ...admin, logoUrl: '/old.png' });
    const remove = screen.getByRole('button', { name: '로고 지우기' });
    expect(screen.getByRole('img', { name: '조직 로고' })).toHaveAttribute('src', '/old.png');
    fireEvent.click(remove);
    expect(screen.getByText('운')).toBeVisible();
    expect(screen.queryByRole('img', { name: '조직 로고' })).toBeNull();
    expect(remove).not.toBeInTheDocument();
    fireEvent.click(fields().save);
    await waitFor(() => expect(patches).toEqual([{ logoAttachmentId: '' }]));
    expect(uploads).toEqual([]);
  });

  it('로고 업로드가 실패하면 이전 로고를 복구하고 쓴 소개와 스위치를 남긴다', async () => {
    const { patches, put } = openForm({ ...admin, logoUrl: '/old.png' });
    put.mockResolvedValue(reply(500));
    const { bio, toggle, save } = fields();
    change(bio, '새 소개');
    fireEvent.click(toggle);
    const file = new File([new Uint8Array(2 * 1024 * 1024)], 'logo.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('로고 파일'), { target: { files: [file] } });
    expect(screen.getByRole('img', { name: '조직 로고' })).toHaveAttribute('src', 'blob:preview');
    fireEvent.click(save);

    expect(await screen.findByText('로고를 올리지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
    expect(put).toHaveBeenCalledWith(file);
    expect(screen.getByRole('img', { name: '조직 로고' })).toHaveAttribute('src', '/old.png');
    expect(bio).toHaveValue('새 소개');
    expect(toggle).not.toBeChecked();
    expect(save).toBeEnabled();
    expect(patches).toEqual([]);
    expect(mockReplace).not.toHaveBeenCalled();
    fireEvent.click(save);
    await waitFor(() => expect(patches).toEqual([{ description: '새 소개', isAcceptingJoinRequests: false }]));
    expect(put).toHaveBeenCalledTimes(1);
  });
});
