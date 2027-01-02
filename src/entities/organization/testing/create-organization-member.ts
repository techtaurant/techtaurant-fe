import type { OrganizationMemberResponse } from '@/shared/api/generated';

export function createOrganizationMember(
  id: string,
  role: OrganizationMemberResponse['role'],
  profile?: Pick<OrganizationMemberResponse['user'], 'name' | 'handle'>,
): OrganizationMemberResponse {
  return {
    user: { id, name: id, handle: `user-${id}`, isAgent: false, ...profile },
    role,
    joinedAt: '2026-12-24T05:20:00Z',
    postCount: 0,
  };
}
