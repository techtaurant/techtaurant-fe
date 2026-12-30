import { ArrowBigUp, AtSign, Bell, Bot, Building2, type LucideIcon, Repeat2, Reply, UserPlus } from 'lucide-react';
import Link from 'next/link';

import { UserAvatar } from '@/entities/user';
import type { NotificationListItemResponse } from '@/shared/api/generated';
import { cn } from '@/shared/lib/cn';
import { formatDisplayTime } from '@/shared/lib/format-date';
import { Item, ItemContent, ItemDescription, ItemMedia } from '@/shared/ui/item';
import { getActivityTargetPath } from '@/views/activity/lib/get-activity-target-path';
import { ActivityRowActions } from '@/views/activity/ui/activity-row-actions';

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  REPLY: Reply,
  MENTION: AtSign,
  LIKE: ArrowBigUp,
  REPOST: Repeat2,
  FOLLOW: UserPlus,
  ORGANIZATION: Building2,
  AGENT: Bot,
};
const UNREAD_LABEL = ', 새 알림';

type Props = { notification: NotificationListItemResponse; onRead: (id: string) => void };

export function ActivityRow({ notification, onRead }: Props) {
  const { actor, category, actionText, contentPreview, placeText, createdAt, isRead } = notification;
  if (!actor) return null;

  const Icon = Object.hasOwn(CATEGORY_ICONS, category) ? CATEGORY_ICONS[category] : Bell;

  return (
    <div role="listitem">
      <Item className="relative isolate">
        <span
          aria-hidden
          data-testid={isRead ? undefined : 'activity-unread-dot'}
          className={cn('size-2 shrink-0 self-center rounded-full', !isRead && 'bg-primary')}
        />
        <ItemMedia aria-hidden>
          <span className="relative">
            <UserAvatar
              className="size-10"
              userId={actor.id}
              name={actor.name}
              profileImageUrl={actor.profileImageUrl ?? null}
            />
            <span
              data-testid="activity-type-badge"
              data-category={category}
              className="bg-popover text-foreground ring-background md:ring-card absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full ring-2"
            >
              <Icon className="size-3" strokeWidth={2.5} />
            </span>
          </span>
        </ItemMedia>
        <ItemContent className="min-w-0">
          <Link
            href={getActivityTargetPath(notification, actor.id)}
            onClick={isRead ? undefined : () => onRead(notification.id)}
            className="hover:before:bg-muted focus-visible:after:ring-ring/50 flex flex-col gap-1 outline-none before:absolute before:inset-0 before:-z-10 before:rounded-lg before:transition-colors after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3"
          >
            <p className="text-message">
              <span className="font-bold">{actor.name}</span> <span>{actionText}</span>
              {!isRead && <span className="sr-only">{UNREAD_LABEL}</span>}
            </p>
            {contentPreview && <ItemDescription>{contentPreview}</ItemDescription>}
            <p className="text-meta text-muted-foreground">
              {placeText && `${placeText} · `}
              <time dateTime={createdAt} suppressHydrationWarning>
                {formatDisplayTime(createdAt)}
              </time>
            </p>
          </Link>
        </ItemContent>
        <ActivityRowActions actor={actor} notification={notification} />
      </Item>
    </div>
  );
}
