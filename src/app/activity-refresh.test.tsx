import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useGetNotificationList } from '@/entities/notification';
import { createNotification } from '@/entities/notification/testing/create-notification';
import { getMeQueryKey } from '@/entities/user';
import { useDeletePostDetail } from '@/features/post-detail-interactions/model/use-delete-post-detail';
import { usePostDetailVisibility } from '@/features/post-detail-interactions/model/use-post-detail-visibility';
import { useUserBlock } from '@/features/user-block/model/use-user-block';
import { EMPTY_DRAFT } from '@/views/post-write/model/post-draft';
import { usePostEditAction } from '@/views/post-write/model/use-post-edit-action';

jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn() }) }));

const originalFetch = global.fetch;
const post = { postId: 'post', onSuccess: jest.fn(), onError: jest.fn() };

const useActions = () => {
  const { blockUser } = useUserBlock({ ...post, userId: 'author' });
  const { deletePost } = useDeletePostDetail({ ...post, authorId: 'me' });
  const { toggleVisibility } = usePostDetailVisibility({ ...post, isPrivate: true });
  const { toggleVisibility: makePrivate } = usePostDetailVisibility({ ...post, isPrivate: false });
  const { editPost } = usePostEditAction();
  return {
    차단: blockUser,
    삭제: deletePost,
    공개: toggleVisibility,
    비공개: makePrivate,
    수정: () => editPost({ draft: { ...EMPTY_DRAFT, title: '새 제목' }, isPrivate: false, postId: post.postId }),
  };
};

describe.each([
  { state: '열려 있을 때', away: false },
  { state: '다시 열 때', away: true },
])('활동 목록 갱신 $state', ({ away }) => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each(['차단', '삭제', '공개', '비공개', '수정'] as const)(
    '%s 뒤에는 서버가 다시 준 알림만 남는다',
    async (action) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
      client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
      const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
      const before = [
        createNotification({
          type: 'POST_LIKE',
          arguments: [{ targetType: 'POST', targetId: 'post' }],
          contentPreview: '이전 본문',
        }),
      ];
      const after = action === '수정' || action === '공개' ? [{ ...before[0], contentPreview: '새 제목' }] : [];
      let content = before;
      global.fetch = async (url, init) => {
        if (init?.method !== 'GET') content = after;
        const data = String(url).endsWith('/api/notifications?size=20') ? { content, hasNext: false, size: 20 } : {};
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ data }),
        } as Response;
      };
      const list = renderHook(useGetNotificationList, { wrapper });
      await waitFor(() => expect(list.result.current.data).toEqual(before));
      if (away) list.unmount();
      const actions = renderHook(useActions, { wrapper });

      await act(async () => {
        await actions.result.current[action]();
      });

      await waitFor(() => expect(client.isMutating()).toBe(0));
      const current = away ? renderHook(useGetNotificationList, { wrapper }) : list;
      if (away) expect(current.result.current.data).not.toEqual(before);
      await waitFor(() => expect(current.result.current.data).toEqual(after));
    },
  );
});
