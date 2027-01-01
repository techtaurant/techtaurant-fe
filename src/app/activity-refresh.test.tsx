import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useSearchCategories } from '@/entities/category';
import { createCategory } from '@/entities/category/testing/create-category';
import { useGetNotificationList } from '@/entities/notification';
import { createNotification } from '@/entities/notification/testing/create-notification';
import { useGetUserPostList } from '@/entities/post-list';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { getMeQueryKey } from '@/entities/user';
import { useDeletePostDetail } from '@/features/post-detail-interactions/model/use-delete-post-detail';
import { usePostDetailVisibility } from '@/features/post-detail-interactions/model/use-post-detail-visibility';
import { useUserBlock } from '@/features/user-block/model/use-user-block';
import { EMPTY_DRAFT } from '@/views/post-write/model/post-draft';
import { usePostEditAction } from '@/views/post-write/model/use-post-edit-action';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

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
    수정: () => editPost({ draft: { ...EMPTY_DRAFT, title: '새 제목' }, postId: post.postId }),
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

describe.each(['첫 응답 전', '첫 응답 후'])('프로필 글 목록 갱신 · %s', (when) => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each(['차단', '삭제', '공개', '비공개', '수정'] as const)(
    '%s 뒤 개인·조직 글과 분류별 글과 수는 늦은 응답이 와도 최신 상태를 유지한다',
    async (action) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
      const userId = 'me';
      client.setQueryData(getMeQueryKey(), { data: { id: userId } });
      const late = Promise.withResolvers<void>();
      const requests: string[] = [];
      let changed = false;
      global.fetch = async (input, init) => {
        if (init?.method !== 'GET') changed = true;
        const url = new URL(String(input));
        const id = url.searchParams.get('categoryId');
        const target = url.pathname.endsWith('/categories')
          ? '분류'
          : id
            ? `${url.searchParams.get('publishTarget')}:${id}`
            : url.searchParams.get('publishTarget');
        const title = changed ? '새 글' : '이전 글';
        if (target) {
          requests.push(target);
          if (!changed && when === '첫 응답 전') await late.promise;
        }
        const content = [createPostListItem({ id: String(target), title })];
        if (id === 'db') content.push(createPostListItem({ id: 'sql', title }));
        const data =
          target === '분류' ? [createCategory({ postCount: changed ? 2 : 1 })] : { content, nextCursor: null };
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ data }),
        } as Response;
      };
      const { result, rerender } = renderHook(
        () => {
          const personal = useGetUserPostList({ userId, params: { publishTarget: 'PERSONAL' } });
          const organization = useGetUserPostList({ userId, params: { publishTarget: 'ORGANIZATION' } });
          const leaf = useGetUserPostList({ userId, params: { publishTarget: 'PERSONAL', categoryId: 'sql' } });
          const parent = useGetUserPostList({ userId, params: { publishTarget: 'PERSONAL', categoryId: 'db' } });
          const count = useSearchCategories({ userId, path: '' }).data?.[0].postCount;
          return { count, actions: useActions(), lists: [personal.data, organization.data, leaf.data, parent.data] };
        },
        {
          wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
        },
      );
      const expected = ['ORGANIZATION', 'PERSONAL', 'PERSONAL:db', 'PERSONAL:sql', '분류'];
      const titles = () => [
        result.current.count,
        ...result.current.lists.map((list) => list?.map((item) => item.title)),
      ];
      const rows = (title: string) => [title === '새 글' ? 2 : 1, [title], [title], [title], [title, title]];
      expect([...requests].sort()).toEqual(expected);
      if (when === '첫 응답 후') await waitFor(() => expect(titles()).toEqual(rows('이전 글')));

      try {
        await act(async () => {
          await result.current.actions[action]();
        });
        await waitFor(() => expect(titles()).toEqual(rows('새 글')));
      } finally {
        await act(async () => late.resolve());
      }
      rerender();
      expect(titles()).toEqual(rows('새 글'));
      expect(requests.slice(expected.length).sort()).toEqual(expected);
    },
  );
});
