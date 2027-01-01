import { type DehydratedState, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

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
import { getSearchPostListQueryKey, getSearchSummaryQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import { useGetMe } from '@/entities/user';
import { useOpenUserBlockConfirmModal } from '@/features/user-block';
import { getGetOrganizationPostsApiInfiniteQueryKey, getGetSeriesDetailApiQueryKey } from '@/shared/api/generated';
import { getQueryClient } from '@/shared/api/react-query-provider';

const BLOCKED_NOTICE = `${BLOCK_TARGET.name}님을 차단했어요`;

const POST_WITH_TARGET = {
  id: 'post',
  title: '비동기 I/O 운영기',
  contentPreview: '',
  coauthors: [BLOCK_TARGET],
  readingMinutes: 3,
};

// 글 머리처럼 로그인을 확인한 뒤에 여는 버튼을 보인다.
function BlockButton() {
  const { isPending } = useGetMe();
  const openUserBlockConfirmModal = useOpenUserBlockConfirmModal({
    userId: BLOCK_TARGET.id,
    userName: BLOCK_TARGET.name,
    onSuccess: jest.fn(),
  });

  return isPending ? null : <button onClick={openUserBlockConfirmModal}>차단</button>;
}

const blockButton = <BlockButton />;

function ToggleableConversation() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <>
      <button onClick={() => setIsOpen(!isOpen)}>여닫기</button>
      {isOpen && <Conversation label="관계없는 대화" rootMessageId={UNRELATED_CONVERSATION_ID} />}
    </>
  );
}

const blockUser = async () => {
  fireEvent.click(await screen.findByRole('button', { name: '차단' }));
  fireEvent.click(await screen.findByRole('button', { name: '차단하기' }));
};

describe('글 머리에서 차단', () => {
  const server = setUpBlockableServer();

  const openScreen = async () => {
    const conversation = renderWithConversation(blockButton);
    await waitFor(() => expect(isTargetShown()).toBe(true));
    return conversation;
  };

  it('열린 대화에서 그 사람의 이름, 아이디, 프로필 링크가 사라진다', async () => {
    await openScreen();

    await blockUser();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    expect(isTargetShown()).toBe(false);
  });

  it('읽고 떠난 대화를 다시 열면, 새로 읽는 동안에도 그 사람이 보이지 않는다', async () => {
    const { leaveConversation, openConversation } = await openScreen();
    leaveConversation();
    await blockUser();
    await screen.findByText(BLOCKED_NOTICE);
    const heldReplies = server.holdNextReplies();

    openConversation();
    expect(isTargetShown()).toBe(false);
    await heldReplies.release();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
  });

  it('그 사람과 그 사람의 글이 남지 않게 글이 담긴 목록, 사람 검색 결과, 전체 탭 묶음을 다시 읽게 한다', async () => {
    const queryClient = getQueryClient();
    const listKeys = [
      getPostListQueryKey(),
      getSearchPostListQueryKey({ keyword: '인덱스', size: 20 }),
      getSearchUserListQueryKey({ keyword: '김', size: 20 }),
      getSearchSummaryQueryKey('인덱스'),
      getGetOrganizationPostsApiInfiniteQueryKey('organization-id'),
      getGetSeriesDetailApiQueryKey('series-id'),
    ];
    listKeys.forEach((queryKey) => queryClient.setQueryData(queryKey, {}));
    await openScreen();

    await blockUser();
    await screen.findByText(BLOCKED_NOTICE);

    expect(listKeys.filter((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated)).toEqual(listKeys);
  });

  it('차단하지 못하면 메시지를 다시 읽지 않고 대화도 그대로다', async () => {
    server.failBlock();
    await openScreen();

    await blockUser();
    await screen.findByText(`${BLOCK_TARGET.name}님을 차단하지 못했어요`);

    expect(server.getRepliesRequestCount()).toBe(1);
    expect(isTargetShown()).toBe(true);
  });

  it('메시지를 다시 읽는 요청이 늦거나 실패해도 창이 닫히고 차단했다고 알린다', async () => {
    await openScreen();
    const heldReplies = server.holdNextReplies();

    await blockUser();

    expect(await screen.findByText(BLOCKED_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '차단하기' })).not.toBeInTheDocument();
    await heldReplies.fail();
    expect(screen.getByText(BLOCKED_NOTICE)).toBeInTheDocument();
  });

  it('서버가 그 사람을 남겨 보낸 대화는 비우거나 거듭 읽지 않고 그대로 둔다', async () => {
    server.setFixedReplies([
      createMessage({ id: 'reply', kind: 'REPLY', content: '함께 쓴 글', post: POST_WITH_TARGET }),
    ]);
    renderWithConversation(blockButton);
    const reply = await screen.findByText('함께 쓴 글');

    await blockUser();
    await screen.findByText(BLOCKED_NOTICE);
    await flushQueryUpdates();

    expect(screen.getByText('함께 쓴 글')).toBe(reply);
    expect(server.getRepliesRequestCount()).toBe(2);
  });

  describe('차단했지만 메시지를 다시 읽지 못할 때', () => {
    const blockAndWaitForReplies = async () => {
      const requestCount = server.getRepliesRequestCount();
      await blockUser();
      await screen.findByText(BLOCKED_NOTICE);
      await waitFor(() => expect(server.getRepliesRequestCount()).toBeGreaterThan(requestCount));
      await flushQueryUpdates();
    };

    it('열린 대화에 그 사람을 남기지 않고 불러오지 못했다고 알린다', async () => {
      await openScreen();
      server.setRepliesFailing(true);

      await blockAndWaitForReplies();

      expect(isTargetShown()).toBe(false);
      expect(await screen.findByText(LOAD_FAILED_TEXT)).toBeInTheDocument();
    });

    it('대화를 떠났다가 다시 열면, 새로 읽는 동안에도 그 사람이 보이지 않는다', async () => {
      const { leaveConversation, openConversation } = await openScreen();
      server.setRepliesFailing(true);
      await blockAndWaitForReplies();
      leaveConversation();
      server.setRepliesFailing(false);
      const heldReplies = server.holdNextReplies();

      openConversation();
      expect(isTargetShown()).toBe(false);
      await heldReplies.release();

      expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    });

    it.each([
      ['답글을 쓴 사람', { author: BLOCK_TARGET }],
      ['답글을 받은 사람', { parentAuthor: BLOCK_TARGET }],
      ['본문에서 언급한 사람', { mentions: [{ handle: BLOCK_TARGET.handle, userId: BLOCK_TARGET.id }] }],
      ['글을 함께 쓴 사람', { post: POST_WITH_TARGET }],
    ])('그 사람이 %s으로만 나오는 대화도 남기지 않는다', async (_, position) => {
      server.setFixedReplies([
        createMessage({ id: 'reply', kind: 'REPLY', content: '남으면 안 되는 답글', ...position }),
      ]);
      renderWithConversation(blockButton);
      await screen.findByText('남으면 안 되는 답글');
      server.setRepliesFailing(true);

      await blockAndWaitForReplies();

      expect(screen.queryByText('남으면 안 되는 답글')).not.toBeInTheDocument();
    });

    it('그 사람이 나오지 않는 열린 대화는 읽던 그대로 둔다', async () => {
      renderWithConversation(
        <>
          {blockButton}
          <Conversation label="관계없는 대화" rootMessageId={UNRELATED_CONVERSATION_ID} />
        </>,
      );
      const unrelatedReply = await screen.findByText(UNRELATED_REPLY_TEXT);
      server.setRepliesFailing(true);

      await blockAndWaitForReplies();

      expect(screen.getByText(UNRELATED_REPLY_TEXT)).toBe(unrelatedReply);
    });

    it('그 사람의 id가 남의 답글에 글자로만 적힌 대화는 그대로 둔다', async () => {
      const content = `로그에 "${BLOCK_TARGET.id}"가 찍혔어요`;
      server.setFixedReplies([createMessage({ id: 'reply', kind: 'REPLY', content })]);
      renderWithConversation(blockButton);
      await screen.findByText(content);
      server.setRepliesFailing(true);

      await blockAndWaitForReplies();

      expect(screen.getByText(content)).toBeInTheDocument();
    });

    it('그 사람이 나오지 않는 떠난 대화는 다시 열면 읽던 내용이 바로 보인다', async () => {
      renderWithConversation(
        <>
          {blockButton}
          <ToggleableConversation />
        </>,
      );
      await screen.findByText(UNRELATED_REPLY_TEXT);
      fireEvent.click(screen.getByRole('button', { name: '여닫기' }));
      server.setRepliesFailing(true);
      await blockAndWaitForReplies();

      fireEvent.click(screen.getByRole('button', { name: '여닫기' }));

      expect(screen.getByText(UNRELATED_REPLY_TEXT)).toBeInTheDocument();
    });

    it('다른 대화의 응답이 멈춰 있어도 기다리지 않고 그 사람을 지운다', async () => {
      renderWithConversation(
        <>
          <Conversation label="관계없는 대화" rootMessageId={UNRELATED_CONVERSATION_ID} />
          {blockButton}
        </>,
      );
      await screen.findByText(UNRELATED_REPLY_TEXT);
      await waitFor(() => expect(isTargetShown()).toBe(true));
      server.holdNextReplies();
      server.setRepliesFailing(true);

      await blockAndWaitForReplies();

      expect(isTargetShown()).toBe(false);
    });

    it('다시 읽는 중에 떠난 대화도 다시 열 때 그 사람이 먼저 보이지 않는다', async () => {
      const { leaveConversation, openConversation } = await openScreen();
      server.holdNextReplies();
      await blockAndWaitForReplies();
      leaveConversation();
      await flushQueryUpdates();
      const heldReplies = server.holdNextReplies();

      openConversation();
      expect(isTargetShown()).toBe(false);
      await heldReplies.release();

      expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    });

    it('연결이 끊긴 동안에도 그 사람을 남기지 않고, 연결되면 새로 읽는다', async () => {
      await openScreen();
      server.disconnectAfterBlock();

      await blockUser();
      await screen.findByText(BLOCKED_NOTICE);

      await waitFor(() => expect(isTargetShown()).toBe(false));
      act(() => onlineManager.setOnline(true));

      expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    });
  });

  describe('차단하기 전에 받은 서버 응답으로 대화를 다시 열 때', () => {
    const block = async () => {
      await blockUser();
      await screen.findByText(BLOCKED_NOTICE);
      await flushQueryUpdates();
    };
    const reopen = async (openConversation: (state: DehydratedState) => void, serverState: DehydratedState) => {
      openConversation(serverState);
      expect(isTargetShown()).toBe(false);
      // 이미 캐시에 있는 조회에는 HydrationBoundary가 화면을 그린 뒤에 서버 응답을 넣는다.
      await flushQueryUpdates();
      expect(isTargetShown()).toBe(false);
    };

    // 서버가 미리 읽어 보낸 답글로 대화를 연다. 서버의 시계가 빠르면 그 답글을 받은 때가 브라우저의 지금보다 늦다.
    const openFromServer = async (clockOffset: number) => {
      const oldServerState = server.prefetchReplies({ clockOffset });
      const conversation = await openScreen();
      conversation.openConversation(oldServerState);
      await flushQueryUpdates();
      return { oldServerState, ...conversation };
    };

    describe.each([
      ['와 같으면', 0],
      ['보다 2.5초 빨라도', 2500],
    ])('서버의 시계가 브라우저%s', (_, clockOffset) => {
      it('떠난 대화를 다시 읽는 요청이 늦어도 그 사람이 보이지 않는다', async () => {
        const { oldServerState, leaveConversation, openConversation } = await openFromServer(clockOffset);
        leaveConversation();
        await block();
        const heldReplies = server.holdNextReplies();

        await reopen(openConversation, oldServerState);
        await heldReplies.release();

        expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
        expect(isTargetShown()).toBe(false);
      });

      it('떠난 대화를 다시 읽는 요청이 거듭 실패해도 그 사람이 보이지 않고 불러오지 못했다고 알린다', async () => {
        const { oldServerState, leaveConversation, openConversation } = await openFromServer(clockOffset);
        leaveConversation();
        await block();
        server.setRepliesFailing(true);

        await reopen(openConversation, oldServerState);
        expect(await screen.findByText(LOAD_FAILED_TEXT)).toBeInTheDocument();
        leaveConversation();
        await reopen(openConversation, oldServerState);

        expect(await screen.findByText(LOAD_FAILED_TEXT)).toBeInTheDocument();
      });

      it('떠난 대화를 다시 읽는 요청이 빠르면 바로 새 내용이 보인다', async () => {
        const { oldServerState, leaveConversation, openConversation } = await openFromServer(clockOffset);
        leaveConversation();
        await block();

        await reopen(openConversation, oldServerState);

        expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
        expect(isTargetShown()).toBe(false);
      });

      it.each([
        ['바로 와도', () => {}],
        ['늦어도', () => void server.holdNextReplies()],
        ['실패해도', () => server.setRepliesFailing(true)],
      ])('열린 채 새로 읽은 대화를 떠났다 다시 열면, 응답이 %s 새 내용이 바로 보인다', async (_, setNextReplies) => {
        const { oldServerState, leaveConversation, openConversation } = await openFromServer(clockOffset);
        await block();
        await screen.findByText(MASKED_REPLY_TEXT);
        leaveConversation();
        setNextReplies();

        await reopen(openConversation, oldServerState);

        expect(screen.getByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
      });

      it('한 번 실패한 뒤 새로 읽은 대화를 떠났다 다시 열어도 새 내용이 바로 보인다', async () => {
        const { oldServerState, leaveConversation, openConversation } = await openFromServer(clockOffset);
        const firstRefresh = server.holdNextReplies();
        await block();
        const secondRefresh = server.holdNextReplies();
        await firstRefresh.fail();
        await waitFor(() => expect(isTargetShown()).toBe(false));
        // 새로 읽는 동안 같은 서버 응답이 한 번 더 들어온다.
        await reopen(openConversation, { ...oldServerState });
        await secondRefresh.release();
        await screen.findByText(MASKED_REPLY_TEXT);
        leaveConversation();

        await reopen(openConversation, oldServerState);

        expect(screen.getByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
      });
    });

    it('열려 있던 대화를 다시 읽는 중에 떠났어도 그 사람이 보이지 않는다', async () => {
      const { leaveConversation, openConversation } = await openScreen();
      const oldServerState = server.prefetchReplies();
      server.holdNextReplies();
      await block();
      leaveConversation();
      await flushQueryUpdates();
      const heldReplies = server.holdNextReplies();

      await reopen(openConversation, oldServerState);
      await heldReplies.release();

      expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    });

    it('열려 있던 대화를 다시 읽지 못해 한 번 더 읽는 중에 떠났어도 그 사람이 보이지 않는다', async () => {
      const oldServerState = server.prefetchReplies();
      const { leaveConversation, openConversation } = await openScreen();
      const firstRefresh = server.holdNextReplies();
      await block();
      server.holdNextReplies();
      await firstRefresh.fail();
      await waitFor(() => expect(server.getRepliesRequestCount()).toBe(3));
      leaveConversation();
      await flushQueryUpdates();
      const heldReplies = server.holdNextReplies();

      await reopen(openConversation, oldServerState);
      await heldReplies.release();

      expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    });

    it('차단한 뒤에 받은 서버 응답이면, 다시 읽기를 기다리지 않고 그 내용을 보인다', async () => {
      const { leaveConversation, openConversation } = await openScreen();
      leaveConversation();
      await block();
      server.holdNextReplies();

      await reopen(openConversation, server.prefetchReplies());

      expect(screen.getByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    });

    it('차단한 뒤에 받은 서버 응답이 앞서 받은 것보다 이른 때로 적혀 있어도, 다시 읽어 새 내용을 보인다', async () => {
      const { leaveConversation, openConversation } = await openFromServer(3_600_000);
      leaveConversation();
      await block();

      await reopen(openConversation, server.prefetchReplies());

      expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
      expect(server.getRepliesRequestCount()).toBe(2);
    });

    it('그 사람이 나오지 않는 대화는 다시 읽지 못해도 받은 내용이 보인다', async () => {
      server.setFixedReplies([createMessage({ id: 'reply', kind: 'REPLY', content: UNRELATED_REPLY_TEXT })]);
      const serverState = server.prefetchReplies();
      const { leaveConversation, openConversation } = renderWithConversation(blockButton);
      await screen.findByText(UNRELATED_REPLY_TEXT);
      leaveConversation();
      await block();
      server.setRepliesFailing(true);

      await reopen(openConversation, serverState);

      expect(screen.getByText(UNRELATED_REPLY_TEXT)).toBeInTheDocument();
    });

    it('차단하지 않았으면 다시 읽지 않고 받은 내용이 바로 보인다', async () => {
      const serverState = server.prefetchReplies();
      const { leaveConversation, openConversation } = await openScreen();
      leaveConversation();

      openConversation(serverState);
      await flushQueryUpdates();

      expect(isTargetShown()).toBe(true);
      expect(server.getRepliesRequestCount()).toBe(1);
    });
  });
});
