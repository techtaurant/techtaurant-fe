import type { OrganizationResponse } from '@/shared/api/generated';

type OrganizationRelation = 'member' | 'invited' | 'join-requested' | 'can-request' | 'invite-only';

export function getOrganizationRelation(organization: OrganizationResponse, hasInvite = false): OrganizationRelation {
  if (organization.viewerRole) return 'member';
  if (hasInvite) return 'invited';
  if (organization.viewerJoinRequestStatus === 'PENDING') return 'join-requested';
  return organization.isAcceptingJoinRequests ? 'can-request' : 'invite-only';
}
