import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { getOrganizationQueryKey, getUserOrganizationsQueryKey } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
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
  global.fetch = jest.fn(async (url, options) => {
    const { pathname, searchParams } = new URL(String(url));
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
  return { client, patches, read, update, refresh, checks };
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
});
