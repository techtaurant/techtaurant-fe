import { useOrganizationMemberMutation } from '@/features/organization-member/model/use-organization-member-mutation';
import { type OrganizationMemberResponse, updateMemberRoleApi } from '@/shared/api/generated';

export function useUpdateOrganizationMemberRole(
  organizationId: string,
  { user, role }: OrganizationMemberResponse,
  close: () => void,
) {
  const promote = role === 'MEMBER';
  return useOrganizationMemberMutation({
    organizationId,
    userId: user.id,
    close,
    mutationFn: () => updateMemberRoleApi(organizationId, user.id, { role: promote ? 'ADMIN' : 'MEMBER' }),
    successMessage: `${user.name} 님을 ${promote ? '관리자' : '멤버'}로 바꿨어요`,
    failureMessage: '역할을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.',
  });
}
