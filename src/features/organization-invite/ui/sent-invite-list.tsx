import { UserAvatar } from '@/entities/user';
import type { OrganizationInviteResponse } from '@/shared/api/generated';
import { formatAbsoluteTime } from '@/shared/lib/format-date';
import { Badge } from '@/shared/ui/badge';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia } from '@/shared/ui/item';

const LABEL = '보낸 초대';
const PENDING = '대기 중';

export function SentInviteList({ invites }: { invites: OrganizationInviteResponse[] }) {
  if (!invites.length) return null;

  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-bold">{LABEL}</p>
      <ul aria-label={LABEL} className="-mx-3 flex flex-col gap-1">
        {invites.map(({ inviteId, invitee, invitedAt }) => (
          <li key={inviteId}>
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
              </ItemActions>
            </Item>
          </li>
        ))}
      </ul>
    </div>
  );
}
