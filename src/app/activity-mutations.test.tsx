import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import type { CommentItem } from '@/entities/comment';
import { useGetMyUnreadNotificationCount, useGetNotificationList } from '@/entities/notification';
import { createNotification } from '@/entities/notification/testing/create-notification';
import { getMeQueryKey, getMyBannedUsersQueryKey } from '@/entities/user';
import { useMessageAuthorBlock } from '@/features/message-interactions/model/use-message-author-block';
import { useCommentAuthorBlock } from '@/features/post-comments/model/use-comment-author-block';
import { useDeleteCommentMutation } from '@/features/post-comments/model/use-delete-comment-mutation';
import { PostDetailCommentEditor } from '@/features/post-comments/ui/post-detail-comment-editor';
import { BannedUsersContent } from '@/features/setting/ui/banned-users-content';

const originalFetch = global.fetch;
const author = { id: 'author', name: '하나', handle: 'hana', isAgent: false };
const reply: CommentItem = {
  id: 'reply',
  content: '이전 본문',
  postId: 'post',
  authorId: 'me',
  authorName: '나',
  parentId: 'parent',
  depth: 1,
  likeCount: 1,
  replyCount: 0,
  likeStatus: 'NONE',
  isDeleted: false,
  isBanned: false,
  createdAt: '2026-12-25T01:52:00Z',
  updatedAt: '2026-12-25T01:52:00Z',
};
const like = createNotification({
  id: 'reply-like',
  type: 'COMMENT_LIKE',
  category: 'LIKE',
  actionText: '내 댓글을 추천했어요',
  payloadHtml: '하나님이 내 댓글을 추천했어요',
  actor: author,
  arguments: [{ targetType: 'COMMENT', targetId: reply.id }],
  contentPreview: reply.content,
});

describe.each([
  { state: '목록을 보고 있을 때', away: false },
  { state: '목록으로 돌아올 때', away: true },
])('활동 알림 재조회 $state', ({ away }) => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    ['메시지에서 차단', 'POST /api/users/author/ban'],
    ['댓글에서 차단', 'POST /api/users/author/ban'],
    ['설정에서 차단 해제', 'DELETE /api/users/author/ban'],
    ['답글 수정', 'PATCH /api/comments/reply'],
    ['댓글 삭제', 'DELETE /api/comments/reply'],
  ])('%s 성공 뒤 목록과 안 읽은 수를 다시 읽는다', async (action, request) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const before = action === '설정에서 차단 해제' ? [] : [like];
    const after =
      {
        '설정에서 차단 해제': [like],
        '답글 수정': [{ ...like, contentPreview: '새 본문' }],
        '댓글 삭제': [{ ...like, contentPreview: undefined }],
      }[action] ?? [];
    let changed = false;
    const refreshed = new Set<string>();
    global.fetch = async (url, init) => {
      const path = new URL(String(url), 'http://localhost').pathname;
      if (`${init?.method} ${path}` === request) changed = true;
      const content = changed ? after : before;
      const count = path === '/api/notifications/unread-count';
      if (changed && init?.method === 'GET') refreshed.add(path);
      const data = count ? { unreadCount: content.length } : path === '/api/notifications' ? { content } : [];
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ data }),
      } as Response;
    };
    const list = renderHook(useGetNotificationList, { wrapper });
    const unread = renderHook(() => useGetMyUnreadNotificationCount(), { wrapper });
    await waitFor(() => expect(list.result.current.data).toEqual(before));
    await waitFor(() => expect(unread.result.current.data).toBe(before.length));
    if (away) list.unmount();

    if (action === '메시지에서 차단') {
      const hook = renderHook(() => useMessageAuthorBlock({ author, onBlocked: jest.fn() }), { wrapper });
      act(() => hook.result.current.blockAuthor());
    } else if (action === '댓글에서 차단') {
      const hook = renderHook(useCommentAuthorBlock, { wrapper });
      act(() => hook.result.current.blockCommentAuthor({ targetUserId: author.id }));
    } else if (action === '설정에서 차단 해제') {
      client.setQueryData(getMyBannedUsersQueryKey(), { data: [{ userId: author.id, name: author.name }] });
      render(<BannedUsersContent />, { wrapper });
      fireEvent.click(screen.getByRole('button', { name: '차단 해제' }));
    } else if (action === '답글 수정') {
      render(<PostDetailCommentEditor comment={reply} onEditSuccess={jest.fn()} onCancelEdit={jest.fn()} />, {
        wrapper,
      });
      fireEvent.change(screen.getByRole('textbox'), { target: { value: '새 본문' } });
      fireEvent.click(screen.getByRole('button', { name: '저장' }));
    } else {
      const hook = renderHook(() => useDeleteCommentMutation({ postId: reply.postId }), { wrapper });
      act(() => hook.result.current.deleteComment({ commentId: reply.id }));
    }

    await waitFor(() => expect(changed).toBe(true));
    await waitFor(() => expect(client.getMutationCache().getAll()[0].state.status).toBe('success'));
    const current = away ? renderHook(useGetNotificationList, { wrapper }) : list;
    if (away) expect(current.result.current.data).not.toEqual(before);
    await waitFor(() => expect(current.result.current.data).toEqual(after));
    await waitFor(() => expect(unread.result.current.data).toBe(after.length));
    expect(refreshed).toContain('/api/notifications');
    expect(refreshed).toContain('/api/notifications/unread-count');
  });
});
