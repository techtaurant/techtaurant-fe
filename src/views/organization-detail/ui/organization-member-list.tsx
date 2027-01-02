'use client';

import Link from 'next/link';

import { isLastOrganizationAdmin, ORGANIZATION_ROLE_LABELS, useGetOrganizationMembers } from '@/entities/organization';
import { useGetMe, UserAvatar } from '@/entities/user';
import { OrganizationMemberMenu } from '@/features/organization-member';
import type { OrganizationMemberResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';
import { Badge } from '@/shared/ui/badge';
import { Item, ItemContent, ItemDescription, ItemMedia } from '@/shared/ui/item';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';

const LIST_LABEL = '조직 멤버';
const LOADING_LABEL = '멤버를 불러오는 중';
const LOAD_ERROR_TITLE = '멤버를 불러오지 못했어요.';
const ROLE_ORDER = { ADMIN: 0, MEMBER: 1 };

type Props = { organizationId: string; isAdmin?: boolean };

export function OrganizationMemberList({ organizationId, isAdmin }: Props) {
  const { data: members, isPending, refetch } = useGetOrganizationMembers(organizationId, true);
  const { data: me, error } = useGetMe();
  const viewerId = error ? undefined : me?.id;

  if (isPending) return <OrganizationMemberListSkeleton />;
  if (!members) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />;

  const lastAdmin = viewerId && isLastOrganizationAdmin(members, viewerId);
  const orderedMembers = [...members].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);

  return (
    <div className="flex flex-col gap-1">
      {isAdmin && <p className="text-sm font-bold">멤버 {members.length}명</p>}
      <ul aria-label={LIST_LABEL} className="-mx-3 flex flex-col gap-1">
        {orderedMembers.map((member) => {
          const row = { member, isMe: member.user.id === viewerId };
          const manage = !!isAdmin && !!viewerId && !(row.isMe && lastAdmin);
          return (
            <li key={member.user.id} className="relative">
              <OrganizationMemberItem {...row} manage={manage} />
              {manage && (
                <div className="absolute top-1/2 right-2 -translate-y-1/2">
                  <OrganizationMemberMenu organizationId={organizationId} {...row} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type ItemProps = { member: OrganizationMemberResponse; isMe: boolean; manage: boolean };
function OrganizationMemberItem({ member, isMe, manage }: ItemProps) {
  const { user, role } = member;

  return (
    <Item variant={isMe ? 'muted' : 'default'} render={<Link href={getProfilePath(user.id)} />}>
      <ItemMedia aria-hidden>
        <UserAvatar
          className="size-10"
          fallbackClassName="text-sm font-bold"
          userId={user.id}
          name={user.name}
          profileImageUrl={user.profileImageUrl ?? null}
        />
      </ItemMedia>
      <ItemContent>
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-base font-bold wrap-anywhere break-keep">{user.name}</span>
          {isMe && <Badge variant="secondary">나</Badge>}
          <Badge variant={role === 'ADMIN' ? 'outline-strong' : 'count'} data-testid="organization-member-role">
            <span className="sr-only">역할 </span>
            {ORGANIZATION_ROLE_LABELS[role]}
          </Badge>
        </span>
        <ItemDescription>@{user.handle}</ItemDescription>
      </ItemContent>
      {manage && <span aria-hidden className="size-11 shrink-0 md:size-10" />}
    </Item>
  );
}

function OrganizationMemberListSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL} className="flex flex-col gap-1">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex items-center gap-2.5 py-2.5">
          <Skeleton className="size-10" />
          <div className="flex flex-col gap-1">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-5 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}
