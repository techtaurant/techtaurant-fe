import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { getPostListQueryKey } from '@/entities/post-list';
import { getSearchPostListQueryKey, getSearchSummaryQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import { EMPTY_DRAFT } from '@/views/post-write/model/post-draft';
import { usePostEditAction } from '@/views/post-write/model/use-post-edit-action';
import { usePublishAction } from '@/views/post-write/model/use-publish-action';

const mockLeaveTo = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockLeaveTo, replace: mockLeaveTo }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/write',
}));

const originalFetch = global.fetch;
const DRAFT = { ...EMPTY_DRAFT, title: '인덱스 고르기', content: '본문' };

const usePostWriteActions = () => {
  const { publish } = usePublishAction();
  const { editPost } = usePostEditAction();

  return {
    publishPost: () => publish(DRAFT, 'PUBLISHED'),
    editPost: () => editPost({ draft: DRAFT, isPrivate: false, postId: 'post-id' }),
  };
};

describe('글을 쓴 뒤의 목록', () => {
  beforeEach(() => {
    mockLeaveTo.mockClear();
    global.fetch = async () =>
      ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ status: 200, message: '', data: { id: 'post-id' } }),
      }) as Response;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    { event: '발행하면', action: 'publishPost' },
    { event: '수정하면', action: 'editPost' },
  ] as const)('$event 글 화면으로 가고, 글 목록, 글 검색 결과, 전체 탭 묶음을 다시 읽게 한다', async ({ action }) => {
    const queryClient = new QueryClient();
    const postListKeys = [
      getPostListQueryKey(),
      getSearchPostListQueryKey({ keyword: '인덱스', size: 20 }),
      getSearchSummaryQueryKey('인덱스'),
    ];
    const userSearchKey = getSearchUserListQueryKey({ keyword: '김', size: 20 });
    [...postListKeys, userSearchKey].forEach((queryKey) => queryClient.setQueryData(queryKey, {}));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(usePostWriteActions, { wrapper });

    act(() => result.current[action]());

    await waitFor(() => expect(mockLeaveTo).toHaveBeenCalledWith('/posts/post-id'));
    expect(postListKeys.filter((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated)).toEqual(postListKeys);
    expect(queryClient.getQueryState(userSearchKey)?.isInvalidated).toBe(false);
  });
});
