import Link from 'next/link';

import type { OrganizationResponse } from '@/shared/api/generated';
import { getOrganizationEditPath } from '@/shared/config/navigation';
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
  viewerUnknown?: boolean;
  hasInvite?: boolean;
  isLoadingInvites?: boolean;
};

export function OrganizationHeader({ organization, viewerUnknown, ...inviteState }: Props) {
  const { id, name, description, logoUrl, viewerRole, followerCount, isAcceptingJoinRequests } = organization;
  const joinPolicyLabel = isAcceptingJoinRequests ? JOIN_REQUEST_LABEL : INVITE_ONLY_LABEL;

  return (
    <OwnerHeader
      name={name}
      badge={viewerRole && <OrganizationViewerRoleBadge viewerRole={viewerRole} />}
      caption={
        <>
          조직 블로그 · <span data-testid="organization-join-policy">{joinPolicyLabel}</span>
          {!viewerUnknown && viewerRole === 'ADMIN' && (
            <span className="whitespace-nowrap">
              {' · '}
              <Link
                href={getOrganizationEditPath(id)}
                className="text-foreground -my-3 inline-flex h-11 items-center font-bold underline underline-offset-4"
              >
                조직 수정
              </Link>
            </span>
          )}
        </>
      }
      avatar={{ id, name, imageUrl: logoUrl ?? null }}
    >
      {description && <p className="text-base wrap-break-word break-keep">{description}</p>}
      <OrganizationFollowerCount followerCount={followerCount} />
      {!viewerUnknown && <OrganizationRelationActions organization={organization} {...inviteState} />}
    </OwnerHeader>
  );
}
