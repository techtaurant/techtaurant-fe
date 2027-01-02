import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { getOrganizationQueryKey } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
import { getPostListQueryKey } from '@/entities/post-list';
import {
  getSearchOrganizationListQueryKey,
  getSearchSummaryQueryKey,
  getSearchUserListQueryKey,
} from '@/entities/search';
import { useOrganizationFollow } from '@/features/organization-follow/model/use-organization-follow';

jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: () => ({ data: { id: 'my-id' }, isPending: false }) }));

describe('조직 팔로우', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('끝나면 조직의 조회를 낡은 것으로 표시하고, 부른 쪽에 바뀐 상태를 알린다', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 204 });
    const queryClient = new QueryClient();
    queryClient.setQueryData(getOrganizationQueryKey('org-1'), { data: createOrganization({ id: 'org-1' }) });
    const onSuccess = jest.fn();
    const { result } = renderHook(
      () => useOrganizationFollow({ organizationId: 'org-1', organizationName: '길드', isFollowing: true, onSuccess }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        ),
      },
    );

    act(() => result.current.toggleFollow());

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(false));
    expect(queryClient.getQueryState(getOrganizationQueryKey('org-1'))?.isInvalidated).toBe(true);
  });

  it.each([
    { action: '팔로우하면', isFollowing: false, nextFollowingState: true },
    { action: '팔로우를 취소하면', isFollowing: true, nextFollowingState: false },
  ])(
    '$action 검색 줄의 팔로워 수가 바뀌도록 조직 검색 결과와 전체 탭 묶음만 다시 읽게 한다',
    async ({ isFollowing, nextFollowingState }) => {
      global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 204 });
      const queryClient = new QueryClient();
      const searchKeys = [
        getSearchOrganizationListQueryKey({ keyword: '길드', size: 20 }),
        getSearchSummaryQueryKey('길드'),
      ];
      const unrelatedKeys = [getPostListQueryKey(), getSearchUserListQueryKey({ keyword: '길드', size: 20 })];
      [...searchKeys, ...unrelatedKeys].forEach((queryKey) => queryClient.setQueryData(queryKey, {}));
      const onSuccess = jest.fn();
      const { result } = renderHook(
        () => useOrganizationFollow({ organizationId: 'org-1', organizationName: '길드', isFollowing, onSuccess }),
        {
          wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
          ),
        },
      );

      act(() => result.current.toggleFollow());

      await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(nextFollowingState));
      const refreshedKeys = [...searchKeys, ...unrelatedKeys].filter(
        (queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated,
      );
      expect(refreshedKeys).toEqual(searchKeys);
    },
  );
});
