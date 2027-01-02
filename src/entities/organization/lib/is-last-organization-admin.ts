import type { OrganizationMemberResponse } from '@/shared/api/generated';

export function isLastOrganizationAdmin(members: OrganizationMemberResponse[], userId: string): boolean {
  const admins = members.filter((member) => member.role === 'ADMIN');
  return admins.length === 1 && admins[0].user.id === userId;
}
