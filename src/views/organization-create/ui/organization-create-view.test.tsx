import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useGetUserOrganizations } from '@/entities/organization';
import { getMeQueryKey, startGoogleLogin } from '@/entities/user';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
import { OrganizationCreateView } from '@/views/organization-create/ui/organization-create-view';

const mockReplace = jest.fn();
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: mockReplace }) }));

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

function Memberships() {
  const { data } = useGetUserOrganizations('me-id');
  return <p>{data?.map((org) => org.name).join(', ') || '소속 없음'}</p>;
}

const openForm = (create: () => Promise<Response>) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(getMeQueryKey(), { data: { id: 'me-id' } });
  const posts: unknown[] = [];
  const refresh = jest.fn(() => reply(401));
  const list = jest
    .fn()
    .mockReturnValueOnce(reply(200, []))
    .mockReturnValue(reply(200, [{ id: 'new-id', name: '길드', role: 'ADMIN' }]));
  global.fetch = jest.fn(async (url, options) => {
    const path = new URL(String(url)).pathname;
    if (path === '/api/users/me') return reply(401);
    if (path === '/open-api/users/me-id/organizations') return list();
    if (path === '/open-api/auth/refresh') return refresh();
    if (path === '/api/organizations/name-availability') return reply(200, { isAvailable: true });
    if (path === '/api/organizations' && options?.method === 'POST') {
      posts.push(JSON.parse(String(options.body)));
      return create();
    }
    throw new Error(path);
  });
  render(
    <QueryClientProvider client={queryClient}>
      <OrganizationCreateView />
      <Memberships />
      <Toaster />
    </QueryClientProvider>,
  );
  const name = screen.getByRole('textbox', { name: '이름' });
  const description = screen.getByRole('textbox', { name: '소개' });
  const toggle = screen.getByRole('switch', { name: '가입 요청 받기' });
  const save = screen.getByRole('button', { name: '저장' });
  expect(screen.getByRole('link', { name: '취소' })).toHaveAttribute('href', '/');
  expect(toggle).toBeChecked();
  expect(toggle).toHaveAccessibleDescription('누구나 가입을 요청할 수 있어요');
  expect(description).toHaveAttribute('maxlength', '100');
  fireEvent.change(name, { target: { value: ' 길드 ' } });
  fireEvent.change(description, { target: { value: '소개글' } });
  fireEvent.click(toggle);
  expect(toggle).toHaveAccessibleDescription('초대받은 사람만 들어올 수 있어요');
  return { queryClient, posts, refresh, list, name, description, toggle, save };
};

describe('조직 만들기 화면', () => {
  const originalFetch = global.fetch;
  beforeEach(() => {
    stubViewportWidth(390);
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
    mockReplace.mockClear();
    jest.mocked(startGoogleLogin).mockClear();
  });
  afterEach(() => {
    toast.dismiss();
    global.fetch = originalFetch;
  });

  it('두 번 눌러도 하나만 만들고 내 소속을 다시 읽고 새 조직으로 이동하며 성공을 알린다', async () => {
    const pending = Promise.withResolvers<Response>();
    const { posts, list, name, description, toggle, save } = openForm(() => pending.promise);
    expect(screen.getByText('소속 없음')).toBeVisible();
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(save).toBeDisabled());
    expect(name).toBeDisabled();
    expect(description).toBeDisabled();
    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(list).toHaveBeenCalledTimes(1);
    pending.resolve(reply(201, { id: 'new-id' }));

    expect(await screen.findByText('길드 조직을 만들었어요')).toBeVisible();
    expect(mockReplace).toHaveBeenCalledWith('/orgs/new-id');
    expect(await screen.findByText('길드')).toBeVisible();
    expect(list).toHaveBeenCalledTimes(2);
    expect(posts).toEqual([{ name: '길드', description: '소개글', isAcceptingJoinRequests: false }]);
    expect(save).toBeDisabled();
  });

  it('만료된 인증을 갱신하면 공백뿐인 소개를 빼고 한 번만 다시 보낸다', async () => {
    const create = jest
      .fn()
      .mockResolvedValueOnce(reply(401, null, 3003))
      .mockResolvedValue(reply(201, { id: 'second' }));
    const { posts, refresh, description, save } = openForm(create);
    refresh.mockReturnValue(reply(200));
    fireEvent.change(description, { target: { value: '   ' } });
    fireEvent.click(save);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/orgs/second'));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(posts).toEqual(Array(2).fill({ name: '길드', isAcceptingJoinRequests: false }));
  });

  it.each([409, 500, 401, '내 정보 재조회 후 401'])('%s 실패 시 입력을 유지하고 이유를 알린다', async (failure) => {
    const status = typeof failure === 'number' ? failure : 401;
    const { queryClient, posts, refresh, name, description, toggle, save } = openForm(async () =>
      reply(status, null, status === 409 ? 9002 : status === 401 ? 3008 : 998),
    );
    if (failure === '내 정보 재조회 후 401') {
      await act(() => queryClient.refetchQueries({ queryKey: getMeQueryKey() }));
      expect(queryClient.getQueryState(getMeQueryKey())).toMatchObject({
        data: { data: { id: 'me-id' } },
        error: { httpStatus: 401 },
      });
    }
    await userEvent.click(save);
    expect(startGoogleLogin).not.toHaveBeenCalled();
    if (status === 409) {
      expect(await screen.findByText('이미 사용 중인 이름이에요')).toBeVisible();
      expect(name).toHaveFocus();
      expect(save).toBeDisabled();
    } else {
      expect(await screen.findByText('조직을 만들지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
      expect(save).toBeEnabled();
    }
    expect(refresh).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
    expect(posts).toHaveLength(1);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(name).toHaveValue(' 길드 ');
    expect(description).toHaveValue('소개글');
    expect(toggle).not.toBeChecked();
    fireEvent.change(name, { target: { value: '다른 이름' } });
    expect(screen.queryByText('이미 사용 중인 이름이에요')).toBeNull();
    expect(save).toBeEnabled();
  });
});
