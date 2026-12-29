import { dehydrate } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';

import { refreshCachedMessages } from '@/entities/message/lib/refresh-cached-messages';
import {
  Conversation,
  flushQueryUpdates,
  isTargetShown,
  MASKED_REPLY_TEXT,
  renderWithConversation,
  setUpBlockableServer,
} from '@/entities/message/testing/blockable-conversation';
import { getQueryClient } from '@/shared/api/react-query-provider';

describe('차단이 바뀐 뒤 메시지 다시 읽기', () => {
  const server = setUpBlockableServer();

  // 붙잡은 요청이 있으면 다시 읽기가 끝나지 않으므로 끝나기를 기다리지 않는다.
  const startRefresh = () =>
    act(async () => {
      server.setTargetBlocked(true);
      void refreshCachedMessages(getQueryClient());
      // TanStack Query는 바뀐 값을 다음 차례에 화면에 알린다.
      await new Promise((resolve) => setTimeout(resolve));
    });

  it('열린 대화는 비우지 않고 두었다가 새로 읽은 내용으로 바꾼다', async () => {
    renderWithConversation();
    await waitFor(() => expect(isTargetShown()).toBe(true));
    const heldReplies = server.holdNextReplies();

    await startRefresh();
    expect(isTargetShown()).toBe(true);
    await heldReplies.release();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    expect(isTargetShown()).toBe(false);
  });

  it('차단 직전에 나간 첫 조회가 늦게 도착해도 옛 내용을 보이지 않는다', async () => {
    const heldReplies = server.holdNextReplies();
    renderWithConversation();
    await waitFor(() => expect(server.getRepliesRequestCount()).toBe(1));

    await startRefresh();
    await heldReplies.release();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    expect(isTargetShown()).toBe(false);
  });

  it('다른 대화를 다시 읽는 동안 떠난 대화를 열어도 옛 내용이 먼저 보이지 않는다', async () => {
    const { leaveConversation, openConversation } = renderWithConversation(
      <Conversation label="열어 둔 대화" rootMessageId="other-conversation" />,
    );
    await waitFor(() => expect(isTargetShown()).toBe(true));
    leaveConversation();
    server.holdNextReplies();
    await startRefresh();
    const heldReplies = server.holdNextReplies();

    openConversation();
    expect(isTargetShown()).toBe(false);
    await heldReplies.release();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
  });

  it('다시 읽는 중에 떠난 대화도 다시 열 때 옛 내용이 먼저 보이지 않는다', async () => {
    const { leaveConversation, openConversation } = renderWithConversation();
    await waitFor(() => expect(isTargetShown()).toBe(true));
    server.holdNextReplies();
    await startRefresh();
    await act(async () => leaveConversation());
    const heldReplies = server.holdNextReplies();

    openConversation();
    expect(isTargetShown()).toBe(false);
    await heldReplies.release();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
  });

  it('브라우저에 남은 옛 서버 응답으로 대화를 다시 열어도, 옛 내용이 보이지 않고 새 내용으로 바뀐다', async () => {
    const { leaveConversation, openConversation } = renderWithConversation();
    await waitFor(() => expect(isTargetShown()).toBe(true));
    const oldServerState = dehydrate(getQueryClient());
    leaveConversation();
    await startRefresh();
    const heldReplies = server.holdNextReplies();

    openConversation(oldServerState);
    expect(isTargetShown()).toBe(false);
    await flushQueryUpdates();
    expect(isTargetShown()).toBe(false);
    await heldReplies.release();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    expect(isTargetShown()).toBe(false);
  });

  it('서버의 시계가 빨라 받은 때가 지금보다 늦은 대화를 거듭 비워도, 그 서버 응답이 다시 보이지 않는다', async () => {
    const oldServerState = server.prefetchReplies({ clockOffset: 2500 });
    const { leaveConversation, openConversation } = renderWithConversation();
    await waitFor(() => expect(isTargetShown()).toBe(true));
    openConversation(oldServerState);
    await flushQueryUpdates();
    leaveConversation();
    await startRefresh();
    await startRefresh();
    server.holdNextReplies();

    openConversation(oldServerState);
    await flushQueryUpdates();

    expect(isTargetShown()).toBe(false);
  });
});
