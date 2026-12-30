import type { OrganizationResponse } from '@/shared/api/generated';

type OrganizationRelation = 'member' | 'join-requested' | 'can-request' | 'invite-only';

export function getOrganizationRelation(organization: OrganizationResponse): OrganizationRelation {
  if (organization.viewerRole) return 'member';
  if (organization.viewerJoinRequestStatus === 'PENDING') return 'join-requested';
  return organization.isAcceptingJoinRequests ? 'can-request' : 'invite-only';
}
