import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  BLOCK_TARGET,
  Conversation,
  flushQueryUpdates,
  isTargetShown,
  LOAD_FAILED_TEXT,
  MASKED_REPLY_TEXT,
  renderWithConversation,
  setUpBlockableServer,
  UNRELATED_CONVERSATION_ID,
  UNRELATED_REPLY_TEXT,
} from '@/entities/message/testing/blockable-conversation';
import { createMessage } from '@/entities/message/testing/create-message';
import { getPostListQueryKey } from '@/entities/post-list';
import { getSearchPostListQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import {
  getMyBannedUsersQueryKey,
  getUserFollowCountsQueryKey,
  getUserFollowersQueryKey,
  getUserFollowingsQueryKey,
  getUserProfileQueryKey,
} from '@/entities/user';
import { MessageMoreMenu } from '@/features/message-interactions/ui/message-more-menu';
import { MessageRowWithActions } from '@/features/message-interactions/ui/message-row-with-actions';
import { getQueryClient } from '@/shared/api/react-query-provider';

const MY_MESSAGE = createMessage({ id: 'root' });
const TARGET_REPLY = createMessage({ id: 'reply', kind: 'REPLY', author: BLOCK_TARGET });
const targetMoreMenu = <MessageMoreMenu message={TARGET_REPLY} rootMessage={MY_MESSAGE} />;
const BLOCKED_NOTICE = `${BLOCK_TARGET.name}님을 차단했어요`;
const BLOCK_FAILED_NOTICE = `${BLOCK_TARGET.name}님을 차단하지 못했어요. 잠시 후 다시 시도해 주세요.`;

const SIGNED_OUT_RESPONSE = {
  ok: false,
  status: 401,
  json: async () => ({ status: 3001 }),
  clone: () => SIGNED_OUT_RESPONSE,
} as Response;

const getMoreButton = () => screen.getByRole('button', { name: '더 보기' });
const getMenuItemNames = () => screen.getAllByRole('menuitem').map(({ textContent }) => textContent);

describe('메시지의 "더 보기"', () => {
  const server = setUpBlockableServer();

  beforeAll(() => {
    // Base UI는 메뉴 항목을 고를 때 PointerEvent를 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  const openBlockDialog = async (moreButton = getMoreButton()) => {
    const user = userEvent.setup();
    await user.click(moreButton);
    await user.click(await screen.findByRole('menuitem', { name: '이 사용자 차단하기' }));
    return { user, blockDialog: await screen.findByRole('alertdialog', { name: '이 사용자를 차단할까요?' }) };
  };

  const blockTarget = async (moreButton?: HTMLElement) => {
    const { user, blockDialog } = await openBlockDialog(moreButton);
    await user.click(within(blockDialog).getByRole('button', { name: '차단하기' }));
    return { user, blockDialog };
  };

  const openScreen = async () => {
    const conversation = renderWithConversation(targetMoreMenu);
    await waitFor(() => expect(isTargetShown()).toBe(true));
    return conversation;
  };

  describe('메뉴 항목', () => {
    const openMenu = async (moreMenu = targetMoreMenu) => {
      renderWithConversation(moreMenu);
      await flushQueryUpdates();
      await userEvent.click(getMoreButton());
      await screen.findByRole('menu');
    };

    it('내 메시지에는 "메시지 링크 복사"만 있다', async () => {
      await openMenu(<MessageMoreMenu message={MY_MESSAGE} />);
      await waitFor(() => expect(getQueryClient().isFetching()).toBe(0));

      expect(getMenuItemNames()).toEqual(['메시지 링크 복사']);
    });

    it('남의 메시지에는 "메시지 링크 복사", "이 사용자 차단하기"가 차례로 있다', async () => {
      await openMenu();

      expect(await screen.findByRole('menuitem', { name: '이 사용자 차단하기' })).toHaveAttribute(
        'data-variant',
        'destructive',
      );
      expect(getMenuItemNames()).toEqual(['메시지 링크 복사', '이 사용자 차단하기']);
    });

    it.each([
      ['로그인하지 않았으면', async () => SIGNED_OUT_RESPONSE],
      ['로그인했는지 확인하는 중이면', () => new Promise<Response>(() => {})],
    ])('%s 남의 메시지에도 "메시지 링크 복사"만 있다', async (_, respondToMe) => {
      global.fetch = respondToMe;

      await openMenu();
      await flushQueryUpdates();

      expect(getMenuItemNames()).toEqual(['메시지 링크 복사']);
    });
  });

  it('답글의 "메시지 링크 복사"를 누르면 사이트 주소까지 붙은 답글의 주소를 복사하고 알린다', async () => {
    // user-event가 읽고 쓸 수 있는 클립보드를 넣어 준다.
    const user = userEvent.setup();
    renderWithConversation(targetMoreMenu);

    await user.click(getMoreButton());
    await user.click(await screen.findByRole('menuitem', { name: '메시지 링크 복사' }));

    expect(await screen.findByText('메시지 링크를 복사했어요')).toBeInTheDocument();
    const replyPath = '/rooms/0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c80?focus=reply';
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}${replyPath}`);
  });

  describe('차단', () => {
    it('대화 안의 메뉴에서 차단하면 그 사람이 대화에서 사라지고 차단했다고 알린다', async () => {
      renderWithConversation(
        <Conversation label="관계없는 대화" rootMessageId={UNRELATED_CONVERSATION_ID} />,
        (row) => <MessageRowWithActions {...row} />,
      );
      await screen.findByText(UNRELATED_REPLY_TEXT);
      const targetContent = await screen.findByText('p99도 보셨나요?');
      const targetRow = targetContent.closest<HTMLElement>('[data-slot="message"]')!;
      const heldReplies = server.holdNextReplies();

      await blockTarget(within(targetRow).getByRole('button', { name: '더 보기' }));
      // 답글이 가려져 메뉴와 창이 먼저 사라진 뒤에, 나머지 대화의 응답이 온다.
      await screen.findByText(MASKED_REPLY_TEXT);
      expect(isTargetShown()).toBe(false);
      await heldReplies.release();

      expect(await screen.findByText(BLOCKED_NOTICE)).toBeInTheDocument();
    });

    it('메시지를 다 다시 읽을 때까지 창이 닫히지 않고, 다 읽으면 닫히며 알린다', async () => {
      await openScreen();
      const heldReplies = server.holdNextReplies();

      const { user, blockDialog } = await blockTarget();
      await waitFor(() => expect(server.getRepliesRequestCount()).toBe(2));
      await user.keyboard('{Escape}');

      expect(blockDialog).toBeInTheDocument();
      expect(within(blockDialog).getByRole('button', { name: '취소' })).toBeDisabled();
      expect(within(blockDialog).getByRole('button', { name: '차단하기' })).toBeDisabled();
      expect(screen.queryByText(BLOCKED_NOTICE)).not.toBeInTheDocument();
      await heldReplies.release();

      expect(await screen.findByText(BLOCKED_NOTICE)).toBeInTheDocument();
      await waitFor(() => expect(blockDialog).not.toBeInTheDocument());
    });

    it('차단했지만 메시지를 다시 읽지 못해도 창이 닫히고 차단했다고 알린다', async () => {
      await openScreen();
      server.setRepliesFailing(true);

      const { blockDialog } = await blockTarget();

      expect(await screen.findByText(BLOCKED_NOTICE)).toBeInTheDocument();
      await waitFor(() => expect(blockDialog).not.toBeInTheDocument());
      expect(isTargetShown()).toBe(false);
      expect(screen.getByText(LOAD_FAILED_TEXT)).toBeInTheDocument();
    });

    it('읽어 둔 다른 대화를 차단한 뒤에 다시 열면, 새로 읽는 동안에도 그 사람이 보이지 않는다', async () => {
      const { leaveConversation, openConversation } = await openScreen();
      leaveConversation();
      await blockTarget();
      await screen.findByText(BLOCKED_NOTICE);
      const heldReplies = server.holdNextReplies();

      openConversation();
      expect(isTargetShown()).toBe(false);
      await heldReplies.release();

      expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
      expect(isTargetShown()).toBe(false);
    });

    it('글 목록, 글과 사람의 검색 결과, 차단한 계정, 나와 그 사람의 프로필과 팔로우를 다시 읽게 한다', async () => {
      const queryClient = getQueryClient();
      const getUserQueryKeys = (userId: string) => [
        getUserProfileQueryKey(userId),
        getUserFollowersQueryKey(userId),
        getUserFollowingsQueryKey(userId),
        getUserFollowCountsQueryKey(userId),
      ];
      const changedQueryKeys = [
        getPostListQueryKey(),
        getSearchPostListQueryKey({ keyword: '인덱스', size: 20 }),
        getSearchUserListQueryKey({ keyword: '김', size: 20 }),
        getMyBannedUsersQueryKey(),
        ...getUserQueryKeys(MY_MESSAGE.author.id),
        ...getUserQueryKeys(BLOCK_TARGET.id),
      ];
      [...changedQueryKeys, ...getUserQueryKeys('unrelated-user')].forEach((queryKey) =>
        queryClient.setQueryData(queryKey, {}),
      );
      await openScreen();

      await blockTarget();
      await screen.findByText(BLOCKED_NOTICE);

      const outdatedQueries = queryClient.getQueryCache().findAll({ predicate: ({ state }) => state.isInvalidated });
      expect(outdatedQueries.map(({ queryKey }) => queryKey)).toEqual(changedQueryKeys);
    });

    it.each(['취소', 'Esc'])('창에서 %s를 누르면 차단하지 않고 포커스가 "더 보기"로 돌아온다', async (cancelInput) => {
      const fetchSpy = jest.spyOn(global, 'fetch');
      await openScreen();
      const { user, blockDialog } = await openBlockDialog();

      if (cancelInput === 'Esc') await user.keyboard('{Escape}');
      else await user.click(within(blockDialog).getByRole('button', { name: '취소' }));

      await waitFor(() => expect(getMoreButton()).toHaveFocus());
      expect(blockDialog).not.toBeInTheDocument();
      expect(fetchSpy).not.toHaveBeenCalledWith(expect.stringMatching(/\/ban$/), expect.anything());
    });

    it('차단하지 못하면 창을 그대로 두고 알리며, 메시지를 다시 읽지 않는다', async () => {
      server.failBlock();
      await openScreen();

      const { blockDialog } = await blockTarget();

      expect(await screen.findByText(BLOCK_FAILED_NOTICE)).toBeInTheDocument();
      expect(blockDialog).toBeInTheDocument();
      expect(within(blockDialog).getByRole('button', { name: '차단하기' })).toBeEnabled();
      expect(server.getRepliesRequestCount()).toBe(1);
      expect(screen.getByText('p99도 보셨나요?')).toBeInTheDocument();
    });
  });
});
