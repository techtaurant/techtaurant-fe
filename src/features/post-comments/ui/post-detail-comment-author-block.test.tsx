import { fireEvent, screen, waitFor } from '@testing-library/react';

import {
  BLOCK_TARGET,
  isTargetShown,
  LOAD_FAILED_TEXT,
  MASKED_REPLY_TEXT,
  renderWithConversation,
  setUpBlockableServer,
} from '@/entities/message/testing/blockable-conversation';
import { getPostListQueryKey } from '@/entities/post-list';
import { getSearchPostListQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import { getUserProfileQueryKey } from '@/entities/user';
import { PostDetailCommentItem } from '@/features/post-comments/ui/post-detail-comment-item';
import { getGetOrganizationPostsApiInfiniteQueryKey, getGetSeriesDetailApiQueryKey } from '@/shared/api/generated';
import { getQueryClient } from '@/shared/api/react-query-provider';

const BLOCKED_NOTICE = `${BLOCK_TARGET.name}님을 차단했어요`;

const COMMENT = {
  id: 'comment-1',
  postId: 'post-1',
  authorId: BLOCK_TARGET.id,
  authorName: BLOCK_TARGET.name,
  content: '댓글',
  depth: 0,
  likeCount: 0,
  replyCount: 0,
  likeStatus: 'NONE' as const,
  isDeleted: false,
  isBanned: false,
  createdAt: '2026-12-25T00:00:00Z',
  updatedAt: '2026-12-25T00:00:00Z',
};

const blockCommentAuthor = async () => {
  await waitFor(() => expect(screen.getAllByRole('button')).toHaveLength(3));
  fireEvent.click(screen.getAllByRole('button')[0]);
  fireEvent.click(await screen.findByText('차단하기'));
  await screen.findByText('이 사용자를 차단할까요?');
  fireEvent.click(screen.getByRole('button', { name: '차단하기' }));
};

describe('댓글에서 차단', () => {
  const server = setUpBlockableServer();

  const openScreen = async () => {
    const conversation = renderWithConversation(
      <PostDetailCommentItem comment={COMMENT} postAuthorId="post-author" onRequireLogin={jest.fn()} />,
    );
    await waitFor(() => expect(isTargetShown()).toBe(true));
    return conversation;
  };

  it('열린 대화에서 그 사람의 이름, 아이디, 프로필 링크가 사라진다', async () => {
    await openScreen();

    await blockCommentAuthor();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    expect(isTargetShown()).toBe(false);
  });

  it('읽고 떠난 대화를 다시 열면, 새로 읽는 동안에도 그 사람이 보이지 않는다', async () => {
    const { leaveConversation, openConversation } = await openScreen();
    leaveConversation();
    await blockCommentAuthor();
    await screen.findByText(BLOCKED_NOTICE);
    const heldReplies = server.holdNextReplies();

    openConversation();
    expect(isTargetShown()).toBe(false);
    await heldReplies.release();

    expect(await screen.findByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
  });

  it('차단했지만 메시지를 다시 읽지 못하면, 열린 대화에 그 사람을 남기지 않고 불러오지 못했다고 알린다', async () => {
    await openScreen();
    server.setRepliesFailing(true);

    await blockCommentAuthor();
    await screen.findByText(BLOCKED_NOTICE);

    await waitFor(() => expect(isTargetShown()).toBe(false));
    expect(await screen.findByText(LOAD_FAILED_TEXT)).toBeInTheDocument();
  });

  it('글이 담긴 목록, 사람 검색 결과, 그 사람의 프로필을 다시 읽게 한다', async () => {
    const queryClient = getQueryClient();
    const outdatedQueryKeys = [
      getPostListQueryKey(),
      getSearchPostListQueryKey({ keyword: '인덱스', size: 20 }),
      getSearchUserListQueryKey({ keyword: '김', size: 20 }),
      getGetOrganizationPostsApiInfiniteQueryKey('organization-id'),
      getGetSeriesDetailApiQueryKey('series-id'),
      getUserProfileQueryKey(BLOCK_TARGET.id),
    ];
    outdatedQueryKeys.forEach((queryKey) => queryClient.setQueryData(queryKey, {}));
    await openScreen();

    await blockCommentAuthor();
    await screen.findByText(BLOCKED_NOTICE);

    const refreshedKeys = outdatedQueryKeys.filter((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated);
    expect(refreshedKeys).toEqual(outdatedQueryKeys);
  });

  it('차단하지 못하면 메시지를 다시 읽지 않고 대화도 그대로다', async () => {
    server.failBlock();
    await openScreen();

    await blockCommentAuthor();
    await screen.findByText(`${BLOCK_TARGET.name}님을 차단하지 못했어요`);

    expect(server.getRepliesRequestCount()).toBe(1);
    expect(isTargetShown()).toBe(true);
  });

  it('메시지를 다시 읽는 요청이 늦거나 실패해도 창이 닫히고 차단했다고 알린다', async () => {
    await openScreen();
    const heldReplies = server.holdNextReplies();

    await blockCommentAuthor();

    expect(await screen.findByText(BLOCKED_NOTICE)).toBeInTheDocument();
    expect(screen.queryByText('이 사용자를 차단할까요?')).not.toBeInTheDocument();
    await heldReplies.fail();
    expect(screen.getByText(BLOCKED_NOTICE)).toBeInTheDocument();
  });
});
