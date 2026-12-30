'use client';

import { UserAvatar } from '@/entities/user';
import { useOrganizationInviteResponse } from '@/features/organization-invite/model/use-organization-invite-response';
import type { ReceivedOrganizationInviteResponse } from '@/shared/api/generated';
import { formatDisplayTime } from '@/shared/lib/format-date';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';

export function OrganizationInviteBanner({ invite }: { invite: ReceivedOrganizationInviteResponse }) {
  const { invitedAt, inviter } = invite;
  const { id, name, profileImageUrl = null } = inviter;
  const { isResponding, acceptInvite, declineInvite } = useOrganizationInviteResponse(invite);
  const pending = { disabled: isResponding, focusableWhenDisabled: true };

  return (
    <div className="px-page-gutter pb-4 md:px-6">
      <Alert role="region" aria-label="조직 초대">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <UserAvatar className="size-10" userId={id} name={name} profileImageUrl={profileImageUrl} />
            <p className="text-sm wrap-anywhere break-keep">
              <span className="font-bold">{name}</span>님이 이 조직에 초대했어요 ·{' '}
              <time dateTime={invitedAt} suppressHydrationWarning>
                {formatDisplayTime(invitedAt)}
              </time>
            </p>
          </div>
          <div className="flex gap-2">
            <Button {...pending} onClick={acceptInvite}>
              수락
            </Button>
            <Button {...pending} variant="outline" onClick={declineInvite}>
              거절
            </Button>
          </div>
        </div>
      </Alert>
    </div>
  );
}
