import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createNotification } from '@/entities/notification/testing/create-notification';
import { getMeQueryKey, getUserFollowingsQueryKey } from '@/entities/user';
import { useUserBlock } from '@/features/user-block';
import { UserFollowButton } from '@/features/user-follow';
import { customFetch } from '@/shared/api/custom-fetch';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';
import { ActivityRow } from '@/views/activity/ui/activity-row';

jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const jun = { id: 'jun', name: '프론트준', handle: 'frontjun', isAgent: false };
const follow = createNotification({ actor: jun });
const otherFollow = createNotification({
  id: 'other',
  actor: { id: 'ferris', name: '페리스', handle: 'ferris', isAgent: false },
});
const followButton = { name: '프론트준 님 맞팔로우' };
const followingJun = { data: [{ userId: jun.id }] };
const client = getQueryClient();
const request = jest.mocked(customFetch);

function renderRows(...notifications: ReturnType<typeof createNotification>[]) {
  return render(
    <ReactQueryProvider>
      {notifications.map((notification) => (
        <ActivityRow key={notification.id} notification={notification} isNew={!notification.readAt} />
      ))}
      <Toaster />
    </ReactQueryProvider>,
  );
}

describe('활동 맞팔로우', () => {
  beforeEach(() => {
    stubViewportWidth(1440);
    client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
    client.setQueryData(getUserFollowingsQueryKey('me'), { data: [] });
    request.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    toast.dismiss();
    client.clear();
  });

  it('성공하면 누른 행의 버튼만 결과 글자로 바꾸고 포커스를 옮기며 토스트를 띄운다', async () => {
    const pending = Promise.withResolvers<unknown>();
    request.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(followingJun);
    renderRows(follow, otherFollow);
    const [first, second] = screen.getAllByRole('listitem');
    const button = within(first).getByRole('button', followButton);
    expect(button).toHaveTextContent('맞팔로우');

    fireEvent.click(button);
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/users\/jun\/follow$/),
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    fireEvent.click(button);
    pending.resolve({ data: { userId: jun.id } });

    expect(await screen.findByText('프론트준 님을 맞팔로우했어요')).toBeVisible();
    expect(request.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
    const result = await within(first).findByTestId('activity-action-result');
    expect(result).toHaveTextContent('맞팔로우함');
    expect(result).toHaveAttribute('tabindex', '-1');
    expect(result).toHaveFocus();
    expect(within(first).queryByRole('button')).toBeNull();
    expect(within(second).getByRole('button', { name: '페리스 님 맞팔로우' })).toBeVisible();
    expect(within(second).queryByTestId('activity-action-result')).toBeNull();
  });

  it('이미 팔로우한 사람은 결과만 보이고 포커스를 가져가지 않는다', () => {
    client.setQueryData(getUserFollowingsQueryKey('me'), followingJun);

    renderRows(follow);

    const result = screen.getByTestId('activity-action-result');
    expect(result).toHaveTextContent('맞팔로우함');
    expect(result).not.toHaveFocus();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('실패하면 다시 누를 수 있는 버튼을 남기고 오류를 알린다', async () => {
    request.mockRejectedValueOnce(new Error('API Error: 500'));
    renderRows(follow);

    fireEvent.click(screen.getByRole('button', followButton));

    expect(await screen.findByText('맞팔로우하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
    expect(screen.getByRole('button', followButton)).toBeEnabled();
    expect(screen.getByRole('button', followButton)).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByTestId('activity-action-result')).toBeNull();
  });

  it('처음 읽는 동안 버튼 대신 뼈대를 보이고, 목록이 오면 팔로우 상태를 보인다', async () => {
    client.removeQueries({ queryKey: getUserFollowingsQueryKey('me') });
    const pending = Promise.withResolvers<unknown>();
    request.mockReturnValueOnce(pending.promise);

    renderRows(follow);

    const row = screen.getByRole('listitem');
    const skeleton = row.querySelector('[data-slot="skeleton"]');
    expect(skeleton).toBeInTheDocument();
    expect(skeleton).toBeVisible();
    expect(within(row).queryByRole('button')).toBeNull();
    pending.resolve(followingJun);
    expect(await within(row).findByText('맞팔로우함')).toBeVisible();
    expect(row.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it('팔로우 행에만 링크 밖에 버튼이 있고 링크 다음에 키보드로 닿는다', async () => {
    const user = userEvent.setup();
    renderRows(
      follow,
      createNotification({ id: 'post', type: 'FOLLOWER_POST', category: 'FOLLOW' }),
      createNotification({ id: 'join', type: 'ORGANIZATION_JOIN_REQUESTED', category: 'ORGANIZATION' }),
      createNotification({ id: 'like', type: 'POST_LIKE', category: 'LIKE' }),
    );

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    const button = within(rows[0]).getByRole('button', followButton);
    expect(screen.getAllByRole('button')).toEqual([button]);
    for (const row of rows) expect(within(row).getByRole('link')).not.toContainElement(button);
    within(rows[0]).getByRole('link').focus();
    await user.tab();
    expect(button).toHaveFocus();
  });

  it('같은 사람의 두 알림은 함께 바뀌고 누른 행에만 포커스가 간다', async () => {
    request.mockResolvedValueOnce({ data: { userId: jun.id } }).mockResolvedValueOnce(followingJun);
    renderRows(follow, { ...follow, id: 'again' });
    const [first, second] = screen.getAllByRole('listitem');

    fireEvent.click(within(first).getByRole('button', followButton));

    expect(await within(second).findByText('맞팔로우함')).toBeVisible();
    expect(within(first).getByText('맞팔로우함')).toHaveFocus();
    expect(screen.queryByRole('button', followButton)).toBeNull();
  });

  it.each([
    { action: '팔로우한', before: '팔로우', after: '팔로잉', method: 'POST' },
    { action: '팔로우를 끊은', before: '팔로잉', after: '팔로우', method: 'DELETE' },
  ])('프로필에서 $action 뒤 돌아오면 새 팔로잉 목록에 따라 행이 바뀐다', async ({ before, after, method }) => {
    const isUnfollow = method === 'DELETE';
    if (isUnfollow) client.setQueryData(getUserFollowingsQueryKey('me'), followingJun);
    renderRows(follow).unmount();

    const profile = render(<UserFollowButton userId={jun.id} />, { wrapper: ReactQueryProvider });
    request
      .mockResolvedValueOnce(isUnfollow ? undefined : { data: { userId: jun.id } })
      .mockResolvedValueOnce(isUnfollow ? { data: [] } : followingJun);
    fireEvent.click(screen.getByRole('button', { name: before }));
    await screen.findByRole('button', { name: after });
    profile.unmount();

    expect(request).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/users\/jun\/follow$/),
      expect.objectContaining({ method }),
    );
    expect(request).toHaveBeenCalledWith(
      expect.stringMatching(/\/open-api\/users\/me\/followings$/),
      expect.objectContaining({ method: 'GET' }),
    );
    renderRows(follow);
    if (isUnfollow) {
      expect(screen.getByRole('button', followButton)).toBeVisible();
      expect(screen.queryByText('맞팔로우함')).toBeNull();
    } else {
      expect(screen.getByText('맞팔로우함')).not.toHaveFocus();
      expect(screen.queryByRole('button', followButton)).toBeNull();
    }
  });

  it('다른 화면에서 한 사람을 차단하고 돌아오면 남은 행도 내 팔로잉 목록을 다시 읽는다', async () => {
    client.setQueryData(getUserFollowingsQueryKey('me'), { data: [{ userId: jun.id }, { userId: 'ferris' }] });
    renderRows(follow, otherFollow).unmount();

    const block = renderHook(() => useUserBlock({ userId: 'ferris', onSuccess: jest.fn(), onError: jest.fn() }), {
      wrapper: ReactQueryProvider,
    });
    request.mockResolvedValueOnce({ data: null });
    await act(() => block.result.current.blockUser());
    block.unmount();
    expect(request).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/users\/ferris\/ban$/),
      expect.objectContaining({ method: 'POST' }),
    );

    request.mockResolvedValueOnce(followingJun);
    renderRows(follow);
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        expect.stringMatching(/\/open-api\/users\/me\/followings$/),
        expect.objectContaining({ method: 'GET' }),
      ),
    );
    await waitFor(() => expect(client.getQueryData(getUserFollowingsQueryKey('me'))).toEqual(followingJun));
    expect(screen.getByText('맞팔로우함')).toBeVisible();
  });

  it('계정을 바꾸고 돌아오면 앞 계정의 맞팔로우함을 보이지 않고 새 계정의 목록을 읽는다', async () => {
    client.setQueryData(getUserFollowingsQueryKey('me'), followingJun);
    renderRows(follow).unmount();

    client.setQueryData(getMeQueryKey(), { data: { id: 'another' } });
    const pending = Promise.withResolvers<unknown>();
    request.mockReturnValueOnce(pending.promise);
    renderRows(follow);

    expect(screen.queryByText('맞팔로우함')).toBeNull();
    expect(screen.queryByRole('button', followButton)).toBeNull();
    expect(request).toHaveBeenCalledWith(
      expect.stringMatching(/\/open-api\/users\/another\/followings$/),
      expect.objectContaining({ method: 'GET' }),
    );
    pending.resolve({ data: [] });
    expect(await screen.findByRole('button', followButton)).toBeVisible();
  });

  it('최초 조회 실패 후 재시도 중 빈 곳을 누르면 맞팔로우함이 포커스를 가져가지 않는다', async () => {
    client.removeQueries({ queryKey: getUserFollowingsQueryKey('me') });
    const retry = Promise.withResolvers<unknown>();
    request.mockRejectedValueOnce(new Error('API Error: 500')).mockReturnValueOnce(retry.promise);
    renderRows(follow);

    const row = within(screen.getByRole('listitem'));
    await row.findByRole('button');
    expect(row.queryByRole('button', followButton)).toBeNull();
    expect(row.queryByText('맞팔로우함')).toBeNull();
    expect(row.getByText('팔로잉 목록을 불러오지 못했어요.')).toBeVisible();
    const retryButton = row.getByRole('button', { name: '다시 시도' });
    expect(row.getByRole('link')).not.toContainElement(retryButton);

    const user = userEvent.setup();
    await user.click(retryButton);
    expect(await row.findByRole('status', { name: '팔로잉 목록을 불러오는 중' })).toBeVisible();
    expect(row.queryByRole('button', followButton)).toBeNull();
    await user.click(document.body);
    expect(document.body).toHaveFocus();
    retry.resolve(followingJun);

    expect(await row.findByText('맞팔로우함')).not.toHaveFocus();
    expect(document.body).toHaveFocus();
    expect(row.queryByRole('button')).toBeNull();
    expect(row.queryByText('팔로잉 목록을 불러오지 못했어요.')).toBeNull();
    expect(request.mock.calls.map(([, options]) => options?.method)).toEqual(['GET', 'GET']);
  });

  it.each(['맞팔로우', '맞팔로우함', '다시 시도'])(
    '조회 재시도 후 누른 행의 "%s"에만 포커스가 돌아온다',
    async (result) => {
      const user = userEvent.setup();
      client.removeQueries({ queryKey: getUserFollowingsQueryKey('me') });
      const retry = Promise.withResolvers<unknown>();
      request.mockRejectedValueOnce(new Error('API Error: 500')).mockReturnValueOnce(retry.promise);
      renderRows(follow, { ...follow, id: 'again' });
      const [first, second] = screen.getAllByRole('listitem');
      const row = within(second);
      const otherFocus = jest.fn();
      first.addEventListener('focusin', otherFocus);

      (await row.findByRole('button', { name: '다시 시도' })).focus();
      await user.keyboard('{Enter}');
      await row.findByRole('status', { name: '팔로잉 목록을 불러오는 중' });
      const checkScroll = watchResponseFocus();
      if (result === '다시 시도') retry.reject(new Error('API Error: 500'));
      else retry.resolve(result === '맞팔로우함' ? followingJun : { data: [] });

      const target =
        result === '맞팔로우함'
          ? await row.findByText(result)
          : await row.findByRole('button', result === '맞팔로우' ? followButton : { name: result });
      expect(target).toHaveFocus();
      checkScroll(true);
      expect(otherFocus).not.toHaveBeenCalled();
      expect(request.mock.calls.map(([, options]) => options?.method)).toEqual(['GET', 'GET']);
    },
  );

  it.each([
    ['다시 시도', '빈 곳'],
    ['다시 시도', '다른 버튼'],
    ['맞팔로우', '빈 곳'],
    ['맞팔로우', '다른 버튼'],
    ['맞팔로우', '누른 행'],
    ['맞팔로우', 'Tab 복귀'],
    ['맞팔로우', 'Shift+Tab 복귀'],
  ])('%s 응답 뒤 스크롤 없이 포커스를 유지한다 (%s)', async (action, move) => {
    const user = userEvent.setup();
    const pending = Promise.withResolvers<unknown>();
    const retry = action === '다시 시도';
    if (retry) {
      client.removeQueries({ queryKey: getUserFollowingsQueryKey('me') });
      request.mockRejectedValueOnce(new Error('API Error: 500'));
    }
    request.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(followingJun);
    renderRows(follow, { ...follow, id: 'again' });
    render(<button>다른 버튼</button>);
    const [first, second] = screen.getAllByRole('listitem');
    const row = within(second);
    const other = screen.getByRole('button', { name: '다른 버튼' });
    const otherFocus = jest.fn();
    first.addEventListener('focusin', otherFocus);

    (await row.findByRole('button', retry ? { name: action } : followButton)).focus();
    await user.keyboard('{Enter}');
    if (retry) await row.findByRole('status');
    else await waitFor(() => expect(followPosts()).toHaveLength(1));
    const returned = move === 'Tab 복귀' || move === 'Shift+Tab 복귀';
    if (returned) {
      if (move === 'Shift+Tab 복귀') await user.keyboard('{Tab}{Tab}');
      await user.tab({ shift: move === 'Shift+Tab 복귀' });
      expect(row.getByRole('button', followButton)).toHaveFocus();
    }
    if (move === '빈 곳') await user.click(document.body);
    if (move === '다른 버튼') await user.click(other);
    const movedTo = move === '빈 곳' ? document.body : move === '다른 버튼' ? other : null;
    if (movedTo) expect(movedTo).toHaveFocus();
    const checkScroll = watchResponseFocus(returned);
    pending.resolve(retry ? followingJun : { data: { userId: jun.id } });

    const result = await row.findByText('맞팔로우함');
    if (!retry) await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(movedTo ?? result).toHaveFocus();
    expect(otherFocus).not.toHaveBeenCalled();
    checkScroll(!movedTo);
  });

  it('조회 재시도 중 다른 행의 링크로 옮긴 포커스를 다시 실패해도 가져오지 않는다', async () => {
    client.removeQueries({ queryKey: getUserFollowingsQueryKey('me') });
    const retry = Promise.withResolvers<unknown>();
    request.mockRejectedValueOnce(new Error('API Error: 500')).mockReturnValueOnce(retry.promise);
    renderRows(follow, otherFollow);
    const [first, second] = screen.getAllByRole('listitem');
    const link = within(second).getByRole('link');

    await userEvent.setup().click(await within(first).findByRole('button', { name: '다시 시도' }));
    await within(first).findByRole('status');
    link.focus();
    retry.reject(new Error('API Error: 500'));

    await within(first).findByRole('button', { name: '다시 시도' });
    expect(link).toHaveFocus();
  });

  it('캐시 재조회 중에는 다른 행의 포커스를 유지하고 요청 중 표시나 이전 상태로 보낸 POST가 없다', async () => {
    const user = userEvent.setup();
    const post = Promise.withResolvers<unknown>();
    const refresh = Promise.withResolvers<unknown>();
    request.mockReturnValueOnce(post.promise).mockReturnValue(refresh.promise);
    renderRows(follow, otherFollow);
    const junButton = screen.getByRole('button', followButton);
    const other = screen.getByRole('button', { name: '페리스 님 맞팔로우' });

    await user.click(junButton);
    await waitFor(() => expect(junButton).toHaveAttribute('aria-busy', 'true'));
    expect(other).not.toHaveAttribute('aria-disabled', 'true');
    other.focus();
    post.resolve({ data: { userId: jun.id } });
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        expect.stringMatching(/\/open-api\/users\/me\/followings$/),
        expect.objectContaining({ method: 'GET' }),
      ),
    );
    await user.keyboard('{Enter}');

    expect(request.mock.calls.map(([, options]) => options?.method)).toEqual(['POST', 'GET']);
    expect(other).toHaveFocus();
    expect(other).toHaveAttribute('aria-disabled', 'true');
    expect(other).not.toHaveAttribute('aria-busy');
    expect(other.querySelector('[data-slot="spinner"]')).toBeNull();
    refresh.resolve(followingJun);
    await waitFor(() => expect(other).not.toHaveAttribute('aria-disabled', 'true'));
    expect(other).toBeEnabled();
    expect(followPosts()).toHaveLength(1);
  });

  it('캐시 재조회 중에 비활성화된 맞팔로우 버튼은 응답이 와도 포커스를 유지한다', async () => {
    const refresh = Promise.withResolvers<unknown>();
    request.mockReturnValueOnce(refresh.promise);
    renderRows(follow);
    const button = screen.getByRole('button', followButton);
    button.focus();

    void client.refetchQueries({ queryKey: getUserFollowingsQueryKey('me') });
    await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'));
    expect(button).toHaveFocus();
    expect(button).not.toHaveAttribute('aria-busy');
    expect(button.querySelector('[data-slot="spinner"]')).toBeNull();
    refresh.resolve({ data: [] });

    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
    expect(button).toHaveFocus();
    expect(button).toBeEnabled();
  });

  it('최초 조회 실패 뒤 행의 버튼을 누르면 POST 없이 내 목록만 다시 읽고 빈 목록이면 맞팔로우를 허용한다', async () => {
    client.removeQueries({ queryKey: getUserFollowingsQueryKey('me') });
    request.mockRejectedValueOnce(new Error('API Error: 500')).mockResolvedValue({ data: [] });
    renderRows(follow);

    const action = await screen.findByRole('button');
    await userEvent.setup().click(action);

    expect(request.mock.calls.map(([, options]) => options?.method)).toEqual(['GET', 'GET']);
    expect(request).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/\/open-api\/users\/me\/followings$/),
      expect.objectContaining({ method: 'GET' }),
    );
    const button = await screen.findByRole('button', followButton);
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('같은 사람의 다른 행을 응답 전에 눌러도 한 번만 요청하고 처음 누른 행만 포커스를 받는다', async () => {
    renderRows(follow, { ...follow, id: 'again' });
    const [first, second] = screen.getAllByRole('listitem');
    const finish = await startFollow(within(first).getByRole('button', followButton));

    const otherFocus = jest.fn();
    second.addEventListener('focusin', otherFocus);
    fireEvent.click(within(second).getByRole('button', followButton));
    await finish();

    expect(followPosts()).toHaveLength(1);
    expect(await within(first).findByText('맞팔로우함')).toHaveFocus();
    expect(within(second).getByText('맞팔로우함')).toBeVisible();
    expect(otherFocus).not.toHaveBeenCalled();
    expect(await screen.findAllByText('프론트준 님을 맞팔로우했어요')).toHaveLength(1);
  });

  it.each([
    { from: '활동', open: () => renderRows(follow), name: followButton.name },
    {
      from: '프로필',
      open: () => render(<UserFollowButton userId={jun.id} />, { wrapper: ReactQueryProvider }),
      name: '팔로우',
    },
  ])(
    '$from에서 요청한 뒤 응답 전에 활동을 다시 열고 눌러도 한 번만 요청하고 포커스를 가져가지 않는다',
    async ({ open, name }) => {
      const previous = open();
      const finish = await startFollow(screen.getByRole('button', { name }));
      previous.unmount();

      renderRows(follow);
      fireEvent.click(screen.getByRole('button', followButton));
      await finish();

      expect(followPosts()).toHaveLength(1);
      expect(await screen.findByText('맞팔로우함')).not.toHaveFocus();
    },
  );

  it('요청 중에도 다른 사람의 맞팔로우는 바로 보낸다', async () => {
    renderRows(follow, otherFollow);
    const finish = await startFollow(screen.getByRole('button', followButton));

    await userEvent.setup().click(screen.getByRole('button', { name: '페리스 님 맞팔로우' }));
    const posts = followPosts();
    await finish();

    expect(posts).toEqual([expect.stringMatching(/\/jun\/follow$/), expect.stringMatching(/\/ferris\/follow$/)]);
  });

  it('앞 계정의 요청이 끝나기 전에 계정을 바꾸고 돌아와도 같은 사람을 맞팔로우할 수 있다', async () => {
    const previous = renderRows(follow);
    const finish = await startFollow(screen.getByRole('button', followButton));
    previous.unmount();

    client.setQueryData(getMeQueryKey(), { data: { id: 'another' } });
    client.setQueryData(getUserFollowingsQueryKey('another'), { data: [] });
    renderRows(follow);
    await userEvent.setup().click(screen.getByRole('button', followButton));
    const posts = followPosts();
    await finish();

    expect(posts).toEqual([expect.stringMatching(/\/jun\/follow$/), expect.stringMatching(/\/jun\/follow$/)]);
    expect(await screen.findByText('맞팔로우함')).toHaveFocus();
  });

  it('요청이 실패하면 누른 버튼에 포커스가 남고 다른 행에서 재시도하면 그 행만 포커스를 받는다', async () => {
    const user = userEvent.setup();
    request
      .mockRejectedValueOnce(new Error('API Error: 500'))
      .mockResolvedValueOnce({ data: { userId: jun.id } })
      .mockResolvedValueOnce(followingJun);
    renderRows(follow, { ...follow, id: 'again' });
    const [first, second] = screen.getAllByRole('listitem');
    const failed = within(second).getByRole('button', followButton);

    await user.click(failed);
    expect(await screen.findByText('맞팔로우하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeVisible();
    expect(failed).toHaveFocus();
    const otherFocus = jest.fn();
    second.addEventListener('focusin', otherFocus);
    await user.click(within(first).getByRole('button', followButton));

    expect(await within(first).findByText('맞팔로우함')).toHaveFocus();
    expect(within(second).getByText('맞팔로우함')).toBeVisible();
    expect(otherFocus).not.toHaveBeenCalled();
    expect(followPosts()).toHaveLength(2);
  });
});

function followPosts() {
  return request.mock.calls.filter(([, options]) => options?.method === 'POST').map(([url]) => url);
}

async function startFollow(button: HTMLElement) {
  const pending = Promise.withResolvers<unknown>();
  request.mockImplementation((_, options) =>
    options?.method === 'POST' ? pending.promise : Promise.resolve(followingJun),
  );
  fireEvent.click(button);
  await waitFor(() => expect(followPosts()).toEqual([expect.stringMatching(/\/api\/users\/jun\/follow$/)]));

  return async () => {
    pending.resolve({ data: { userId: jun.id } });
    await waitFor(() => expect(client.isMutating()).toBe(0));
  };
}

function watchResponseFocus(fromButton = false) {
  const focus = jest.spyOn(HTMLElement.prototype, 'focus');
  const scroll = jest.spyOn(Element.prototype, 'scrollIntoView');
  return (shouldFocus: boolean) => {
    expect(scroll).not.toHaveBeenCalled();
    const flags = focus.mock.calls.map(([options]) => options?.preventScroll);
    if (fromButton) expect([[true], [true, true]]).toContainEqual(flags);
    else expect(flags).toEqual(shouldFocus ? [true] : []);
  };
}
