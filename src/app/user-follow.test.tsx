import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMeQueryKey, getUserFollowingsQueryKey } from '@/entities/user';
import { customFetch } from '@/shared/api/custom-fetch';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { UserProfileActions } from '@/views/user-detail/ui/user-profile-actions';

jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('@/shared/api/custom-fetch', () => ({ customFetch: jest.fn() }));

const client = getQueryClient();
const request = jest.mocked(customFetch);
const empty = { data: [] };
const following = { data: [{ userId: 'jun' }] };

describe('프로필 팔로우', () => {
  const view = <UserProfileActions userId="jun" userName="프론트준" isBanned={false} />;

  afterEach(() => {
    client.clear();
    request.mockReset();
  });

  it.each([
    { stage: '최초 조회', cached: undefined, before: '팔로우', after: '팔로잉', fresh: following },
    { stage: '캐시 재조회', cached: empty, before: '팔로우', after: '팔로잉', fresh: following },
    { stage: '캐시 재조회', cached: following, before: '팔로잉', after: '팔로우', fresh: empty },
  ])(
    '$stage 중 "$before" 버튼을 눌러도 목록만 읽고 응답 뒤 "$after" 버튼을 보인다',
    async ({ cached, before, after, fresh }) => {
      client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
      if (cached) client.setQueryData(getUserFollowingsQueryKey('me'), cached, { updatedAt: 1 });
      const pending = Promise.withResolvers<unknown>();
      request.mockReturnValue(pending.promise);
      render(view, { wrapper: ReactQueryProvider });

      const button = screen.getByRole('button', { name: before });
      expect(request).toHaveBeenCalledWith(
        expect.stringMatching(/\/open-api\/users\/me\/followings$/),
        expect.objectContaining({ method: 'GET' }),
      );
      await userEvent.setup().click(button);

      expect(request.mock.calls.map(([, options]) => options?.method)).toEqual(['GET']);
      expect(button.matches(':disabled, [aria-disabled="true"]')).toBe(true);
      pending.resolve(fresh);
      const updated = await screen.findByRole('button', { name: after });
      expect(updated).toBeEnabled();
      expect(updated).not.toHaveAttribute('aria-disabled', 'true');
      expect(request).toHaveBeenCalledTimes(1);
    },
  );
});
