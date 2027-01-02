import { useOrganizationMemberMutation } from '@/features/organization-member/model/use-organization-member-mutation';
import { deleteMemberApi, type OrganizationMemberResponse } from '@/shared/api/generated';

export function useRemoveOrganizationMember(
  organizationId: string,
  { user }: OrganizationMemberResponse,
  close: () => void,
) {
  return useOrganizationMemberMutation({
    organizationId,
    userId: user.id,
    close,
    mutationFn: () => deleteMemberApi(organizationId, user.id),
    successMessage: `${user.name} 님을 내보냈어요`,
    failureMessage: '내보내지 못했어요. 잠시 후 다시 시도해 주세요.',
  });
}
