import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import type { UserFollowListItemResponse } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ModalProvider } from '@/shared/ui/modal';
import { UserProfileHeader } from '@/views/user-detail/ui/user-profile-header';

jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn() }) }));

const PROFILE = createUserProfile({ name: '김하나', followerCount: 3 });

const createFollowUser = (userId: string, name: string, handle: string): UserFollowListItemResponse => ({
  userId,
  name,
  handle,
  profileImageUrl: '',
  followedAt: '2026-12-30T00:00:00Z',
});

const ME = createFollowUser('my-id', '나연주', 'yeonju');
const BANNED_USER = createFollowUser('banned-id', '차단남', 'blocked.man');
const FOLLOWER = createFollowUser('follower-id', '이디비', 'db.lee');
const FOLLOWING = createFollowUser('following-id', '프론트준', 'front.jun');

describe('팔로워와 팔로잉 창', () => {
  const originalFetch = global.fetch;
  let responses: Record<string, unknown>;
  let requestedPaths: string[];

  beforeEach(() => {
    stubViewportWidth(1440);
    responses = {
      '/api/users/me': { id: ME.userId, name: ME.name },
      '/api/users/me/bans': [{ ...BANNED_USER, bannedAt: '2026-12-30T00:00:00Z' }],
      [`/open-api/users/${PROFILE.id}/follow-counts`]: { followerCount: 3, followingCount: 1 },
      [`/open-api/users/${PROFILE.id}/followers`]: [FOLLOWER, ME, BANNED_USER],
      [`/open-api/users/${PROFILE.id}/followings`]: [FOLLOWING],
      [`/open-api/users/${ME.userId}/followings`]: [],
    };
    requestedPaths = [];
    // 정하지 않은 조회는 모두 실패한다.
    global.fetch = async (input) => {
      const { pathname } = new URL(String(input));
      requestedPaths.push(pathname);
      const data = responses[pathname];
      const status = data === undefined ? 500 : 200;
      return {
        ok: status === 200,
        status,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ status, message: '', data }),
      } as Response;
    };
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const openFollowDialog = async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ModalProvider>
          <UserProfileHeader profile={PROFILE} />
        </ModalProvider>
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('button', { name: '김하나 님의 팔로워 3명 보기' }));
    return { user, followDialog: within(await screen.findByRole('dialog', { name: '팔로우' })) };
  };

  it('"팔로잉"을 누르면 이 사람이 팔로우한 사람의 이름과 아이디가 보인다', async () => {
    const { user, followDialog } = await openFollowDialog();
    expect(await followDialog.findByRole('tab', { name: '팔로워 3', selected: true })).toBeInTheDocument();

    await user.click(followDialog.getByRole('tab', { name: '팔로잉 1' }));

    expect(await followDialog.findByRole('link', { name: /프론트준/ })).toBeInTheDocument();
    expect(followDialog.getByText('@front.jun')).toBeInTheDocument();
    expect(followDialog.queryByText('이디비')).not.toBeInTheDocument();
  });

  it('이름은 그 사람의 프로필로 가는 링크이고, 누르면 창이 닫힌다', async () => {
    const { user, followDialog } = await openFollowDialog();
    const followerLink = await followDialog.findByRole('link', { name: /이디비/ });
    expect(followerLink).toHaveAttribute('href', '/users/follower-id');

    await user.click(followerLink);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('목록을 읽지 못하면 실패했다고 알리고, "다시 시도"를 누르면 다시 읽는다', async () => {
    const followersPath = `/open-api/users/${PROFILE.id}/followers`;
    delete responses[followersPath];
    const { user, followDialog } = await openFollowDialog();
    expect(await followDialog.findByText('목록을 불러오지 못했어요.')).toBeInTheDocument();
    responses[followersPath] = [FOLLOWER];

    await user.click(followDialog.getByRole('button', { name: '다시 시도' }));

    expect(await followDialog.findByRole('link', { name: /이디비/ })).toBeInTheDocument();
  });

  it('"다시 시도"를 누른 뒤에도 포커스가 창 안에 남는다', async () => {
    const followersPath = `/open-api/users/${PROFILE.id}/followers`;
    delete responses[followersPath];
    const { user, followDialog } = await openFollowDialog();
    const retryButton = await followDialog.findByRole('button', { name: '다시 시도' });
    responses[followersPath] = [FOLLOWER];

    await user.click(retryButton);
    await followDialog.findByRole('link', { name: /이디비/ });

    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
  });

  it.each([
    { movedTabs: ['팔로잉 1'], failedList: 'followings', name: '프론트준' },
    { movedTabs: ['팔로잉 1', '팔로워 3'], failedList: 'followers', name: '이디비' },
  ])(
    '탭을 $movedTabs 순서로 누른 뒤에 키보드로 "다시 시도"를 눌러도 포커스가 열린 목록에 남는다',
    async ({ movedTabs, failedList, name }) => {
      const failedPath = `/open-api/users/${PROFILE.id}/${failedList}`;
      const list = responses[failedPath];
      delete responses[failedPath];
      const { user, followDialog } = await openFollowDialog();
      for (const tabName of movedTabs) {
        await user.click(await followDialog.findByRole('tab', { name: tabName }));
        await followDialog.findByRole('tabpanel', { name: tabName });
      }
      const retryButton = await followDialog.findByRole('button', { name: '다시 시도' });
      responses[failedPath] = list;

      await user.tab();
      await user.tab();
      expect(retryButton).toHaveFocus();
      await user.keyboard('{Enter}');
      await followDialog.findByRole('link', { name: new RegExp(name) });

      expect(followDialog.getByRole('tabpanel')).toHaveFocus();
    },
  );

  it('내 줄과 내가 차단한 사람의 줄에는 팔로우 버튼이 없다', async () => {
    const { followDialog } = await openFollowDialog();

    expect(await followDialog.findByRole('button', { name: '팔로우' })).toBeInTheDocument();
    const rowsWithButton = followDialog
      .getAllByRole('listitem')
      .filter((row) => within(row).queryByRole('button', { name: '팔로우' }));
    expect(rowsWithButton).toHaveLength(1);
    expect(rowsWithButton[0]).toHaveTextContent('이디비');
  });

  it('로그인하지 않아도 목록이 보이고, 차단 목록은 읽지 않는다', async () => {
    delete responses['/api/users/me'];
    const { followDialog } = await openFollowDialog();

    expect(await followDialog.findAllByRole('button', { name: '팔로우' })).toHaveLength(3);
    expect(requestedPaths).not.toContain('/api/users/me/bans');
  });

  it('팔로워와 팔로잉 수를 읽지 못하면 0명이라고 보이지 않는다', async () => {
    delete responses[`/open-api/users/${PROFILE.id}/follow-counts`];
    const { followDialog } = await openFollowDialog();
    await followDialog.findByRole('link', { name: /이디비/ });

    expect(followDialog.getAllByRole('tab').map(({ textContent }) => textContent)).toEqual(['팔로워', '팔로잉']);
  });
});
