import { OrganizationFollowButton } from '@/features/organization-follow';
import type { OrganizationResponse } from '@/shared/api/generated';

type Props = {
  organization: OrganizationResponse;
};

// 버튼이 몇 개든 같은 너비로 열을 채운다.
export function OrganizationRelationActions({ organization }: Props) {
  const { id, name, isFollowing } = organization;

  return (
    <div className="grid auto-cols-fr grid-flow-col gap-2 pt-2">
      <OrganizationFollowButton organizationId={id} organizationName={name} isFollowing={isFollowing} />
    </div>
  );
}
