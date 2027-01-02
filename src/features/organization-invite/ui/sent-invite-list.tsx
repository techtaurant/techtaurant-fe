import { UserAvatar } from '@/entities/user';
import { useCancelOrganizationInvite } from '@/features/organization-invite/model/use-cancel-organization-invite';
import type { OrganizationInviteResponse } from '@/shared/api/generated';
import { formatAbsoluteTime } from '@/shared/lib/format-date';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia } from '@/shared/ui/item';

const LABEL = '보낸 초대';
const PENDING = '대기 중';
const CANCEL = '취소';

type Props = { organizationId: string; viewerId: string; invites: OrganizationInviteResponse[] };

export function SentInviteList({ invites, ...owner }: Props) {
  if (!invites.length) return null;

  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-bold">{LABEL}</p>
      <ul aria-label={LABEL} className="-mx-3 flex flex-col gap-1">
        {invites.map((invite) => (
          <SentInviteItem key={invite.inviteId} {...owner} invite={invite} />
        ))}
      </ul>
    </div>
  );
}

type ItemProps = Omit<Props, 'invites'> & { invite: OrganizationInviteResponse };

function SentInviteItem({ organizationId, viewerId, invite }: ItemProps) {
  const { invitee, invitedAt } = invite;
  const { busy, cancel } = useCancelOrganizationInvite(organizationId, viewerId, invite);
  return (
    <li>
      <Item>
        <ItemMedia aria-hidden>
          <UserAvatar
            userId={invitee.id}
            name={invitee.name}
            profileImageUrl={invitee.profileImageUrl ?? null}
            className="size-10"
          />
        </ItemMedia>
        <ItemContent>
          <span className="text-base font-bold wrap-anywhere break-keep">{invitee.name}</span>
          <ItemDescription>
            @{invitee.handle} ·{' '}
            <time dateTime={invitedAt} suppressHydrationWarning>
              {formatAbsoluteTime(invitedAt)}에 초대함
            </time>
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Badge variant="secondary">{PENDING}</Badge>
          <Button
            variant="ghost"
            aria-label={`${invitee.name} 님 초대 취소`}
            disabled={busy}
            focusableWhenDisabled
            onClick={cancel}
          >
            {CANCEL}
          </Button>
        </ItemActions>
      </Item>
    </li>
  );
}
