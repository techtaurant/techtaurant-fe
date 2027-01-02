import type { OrganizationResponseViewerRole } from '@/shared/api/generated';

export const ORGANIZATION_ROLE_LABELS: Record<OrganizationResponseViewerRole, string> = {
  ADMIN: '관리자',
  MEMBER: '멤버',
};
