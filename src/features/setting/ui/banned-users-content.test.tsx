import { fireEvent, screen, waitFor } from '@testing-library/react';

import {
  BLOCK_TARGET,
  flushQueryUpdates,
  isTargetShown,
  MASKED_REPLY_TEXT,
  renderWithConversation,
  setUpBlockableServer,
} from '@/entities/message/testing/blockable-conversation';
import { getPostListQueryKey } from '@/entities/post-list';
import { getSearchPostListQueryKey, getSearchSummaryQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import { createSearchSummary } from '@/entities/search/testing/create-search-summary';
import { getUserProfileQueryKey } from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { BannedUsersContent } from '@/features/setting/ui/banned-users-content';
import { getQueryClient } from '@/shared/api/react-query-provider';

const unblockUser = async () => {
  fireEvent.click(await screen.findByRole('button', { name: '차단 해제' }));
};

describe('차단한 계정 목록에서 차단 해제', () => {
  const server = setUpBlockableServer({ isTargetBlocked: true });

  const openScreen = async () => {
    const conversation = renderWithConversation(<BannedUsersContent />);
    await screen.findByText(MASKED_REPLY_TEXT);
    return conversation;
  };

  it('열린 대화에서 가려졌던 답글과 멘션이 다시 보인다', async () => {
    await openScreen();

    await unblockUser();

    await waitFor(() => expect(screen.queryByText(MASKED_REPLY_TEXT)).not.toBeInTheDocument());
    expect(screen.getByText('p99도 보셨나요?')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '@front.jun' })).toHaveLength(2);
  });

  it('읽고 떠난 대화를 다시 열면, 새로 읽는 동안에도 가려진 답글이 보이지 않는다', async () => {
    const { leaveConversation, openConversation } = await openScreen();
    leaveConversation();
    await unblockUser();
    await screen.findByText('차단한 계정이 없어요');
    const heldReplies = server.holdNextReplies();

    openConversation();
    expect(screen.queryByText(MASKED_REPLY_TEXT)).not.toBeInTheDocument();
    await heldReplies.release();

    await waitFor(() => expect(isTargetShown()).toBe(true));
  });

  it('풀기 전에 받은 서버 응답으로 대화를 다시 열어도, 새로 읽는 동안 가려진 답글이 보이지 않는다', async () => {
    const { leaveConversation, openConversation } = await openScreen();
    const oldServerState = server.prefetchReplies();
    leaveConversation();
    await unblockUser();
    await screen.findByText('차단한 계정이 없어요');
    await flushQueryUpdates();
    const heldReplies = server.holdNextReplies();

    openConversation(oldServerState);
    await flushQueryUpdates();
    expect(screen.queryByText(MASKED_REPLY_TEXT)).not.toBeInTheDocument();
    await heldReplies.release();

    await waitFor(() => expect(isTargetShown()).toBe(true));
  });

  it('차단을 풀었지만 메시지를 다시 읽지 못하면, 대화를 비우지 않고 답글을 가려진 채 둔다', async () => {
    await openScreen();
    const heldReplies = server.holdNextReplies();

    await unblockUser();
    await screen.findByText('차단한 계정이 없어요');
    await heldReplies.fail();

    expect(server.getRepliesRequestCount()).toBe(2);
    expect(screen.getByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
  });

  it('차단을 풀지 못하면 메시지를 다시 읽지 않고 답글도 가려진 채다', async () => {
    server.failBlock();
    await openScreen();

    await unblockUser();
    await screen.findByText('차단을 해제하지 못했어요. 잠시 후 다시 시도해 주세요.');

    expect(server.getRepliesRequestCount()).toBe(1);
    expect(screen.getByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
  });

  it('차단을 풀면 그 사람과 그 사람의 글이 돌아오게 글 목록, 글과 사람의 검색 결과를 다시 읽게 한다', async () => {
    const queryClient = getQueryClient();
    const listKeys = [
      getPostListQueryKey(),
      getSearchPostListQueryKey({ keyword: '인덱스', size: 20 }),
      getSearchUserListQueryKey({ keyword: '김', size: 20 }),
    ];
    listKeys.forEach((queryKey) => queryClient.setQueryData(queryKey, {}));
    await openScreen();

    await unblockUser();
    await screen.findByText('차단한 계정이 없어요');

    await waitFor(() => {
      expect(listKeys.filter((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated)).toEqual(listKeys);
    });
  });

  it('차단을 풀면 떠난 검색 화면의 전체 탭 묶음을 비워 다시 읽게 한다', async () => {
    const queryClient = getQueryClient();
    const summaryKey = getSearchSummaryQueryKey('인덱스');
    queryClient.setQueryData(summaryKey, { data: createSearchSummary() });
    await openScreen();

    await unblockUser();
    await screen.findByText('차단한 계정이 없어요');

    await waitFor(() => expect(queryClient.getQueryData(summaryKey)).toBeUndefined());
  });

  it('차단을 풀면 그 사람의 프로필도 다시 읽게 한다', async () => {
    const profileQueryKey = getUserProfileQueryKey(BLOCK_TARGET.id);
    getQueryClient().setQueryData(profileQueryKey, { data: createUserProfile({ isBanned: true }) });
    await openScreen();

    await unblockUser();

    await waitFor(() => expect(getQueryClient().getQueryState(profileQueryKey)?.isInvalidated).toBe(true));
  });
});
