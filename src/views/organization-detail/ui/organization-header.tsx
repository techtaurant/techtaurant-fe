import type { OrganizationResponse } from '@/shared/api/generated';
import { OrganizationRelationActions } from '@/views/organization-detail/ui/organization-relation-actions';
import {
  OrganizationFollowerCount,
  OrganizationViewerRoleBadge,
} from '@/views/organization-detail/ui/organization-viewer-status';
import { OwnerHeader } from '@/widgets/owner-page';

const JOIN_REQUEST_LABEL = '가입 요청 받는 중';
const INVITE_ONLY_LABEL = '초대로만 가입';

type Props = {
  organization: OrganizationResponse;
};

export function OrganizationHeader({ organization }: Props) {
  const { id, name, description, logoUrl, viewerRole, followerCount, isAcceptingJoinRequests } = organization;
  const joinPolicyLabel = isAcceptingJoinRequests ? JOIN_REQUEST_LABEL : INVITE_ONLY_LABEL;

  return (
    <OwnerHeader
      name={name}
      badge={viewerRole && <OrganizationViewerRoleBadge viewerRole={viewerRole} />}
      caption={
        <>
          조직 블로그 · <span data-testid="organization-join-policy">{joinPolicyLabel}</span>
        </>
      }
      avatar={{ id, name, imageUrl: logoUrl ?? null }}
    >
      {description && <p className="text-base wrap-break-word break-keep">{description}</p>}
      <OrganizationFollowerCount followerCount={followerCount} />
      <OrganizationRelationActions organization={organization} />
    </OwnerHeader>
  );
}
