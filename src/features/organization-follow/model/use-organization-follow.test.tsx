import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { getOrganizationQueryKey } from '@/entities/organization';
import { createOrganization } from '@/entities/organization/testing/create-organization';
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
});
