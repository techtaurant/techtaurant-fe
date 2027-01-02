'use client';

import { UserPlus, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { useGetOrganizationJoinRequests } from '@/entities/organization';
import { useGetMe, UserAvatar } from '@/entities/user';
import { useResolveJoinRequest } from '@/features/organization-join-request/model/use-resolve-join-request';
import { ApiError } from '@/shared/api/api-error';
import type { OrganizationJoinRequestResponse, OrganizationResponse } from '@/shared/api/generated';
import { getOrganizationPath, getProfilePath } from '@/shared/config/navigation';
import { formatDisplayTime } from '@/shared/lib/format-date';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia } from '@/shared/ui/item';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';

const LABEL = '기다리는 가입 요청';
const LOADING = '가입 요청을 불러오는 중';
const FAILURE = '가입 요청을 불러오지 못했어요.';
const OPEN_DESCRIPTION = '새 가입 요청이 오면 여기에 보여요. 함께할 사람을 직접 초대할 수도 있어요.';
const CLOSED_DESCRIPTION = '이 조직은 가입 요청을 받지 않아요. 함께할 사람은 멤버 탭에서 초대해 주세요.';
type Props = { organization: OrganizationResponse };

export function OrganizationJoinRequestList({ organization }: Props) {
  const { data: me, error } = useGetMe();
  const loggedOut = error instanceof ApiError && error.httpStatus === 401;
  const viewerId = !loggedOut && organization.viewerRole === 'ADMIN' ? me?.id : undefined;
  const { data, isFetched, isFetching, refetch } = useGetOrganizationJoinRequests(organization.id, viewerId);

  if (!viewerId || data === null) return null;
  if (!isFetched) {
    return (
      <div role="status" aria-label={LOADING}>
        {[1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-2.5 py-2.5">
            <Skeleton className="size-10" />
            <Skeleton className="h-12 flex-1" />
            <Skeleton className="h-10 w-28" />
          </div>
        ))}
      </div>
    );
  }
  if (!data) return <LoadErrorState title={FAILURE} onRetry={refetch} retryDisabled={isFetching} />;
  if (!data.length) return <NoRequests {...organization} />;

  return (
    <ul aria-label={LABEL} className="-mx-3 flex flex-col gap-1">
      {data.map((request) => (
        <li key={request.joinRequestId}>
          <RequestItem id={organization.id} request={request} viewerId={viewerId} />
        </li>
      ))}
    </ul>
  );
}

type Row = { id: string; request: OrganizationJoinRequestResponse; viewerId: string };

function RequestItem({ id, request, viewerId }: Row) {
  const { requester, requestedAt, message, joinRequestId } = request;
  const { name, handle, profileImageUrl } = requester;
  const [open, setOpen] = useState(false);
  const { resolve, busy } = useResolveJoinRequest(id, joinRequestId, name, viewerId);

  const approve = () => resolve('승인');
  function reject() {
    setOpen(false);
    resolve('거절');
  }

  return (
    <Item>
      <ItemMedia aria-hidden>
        <UserAvatar userId={requester.id} name={name} profileImageUrl={profileImageUrl ?? null} className="size-10" />
      </ItemMedia>
      <ItemContent>
        <Link href={getProfilePath(requester.id)} className="w-fit text-base font-bold break-keep hover:underline">
          {name}
        </Link>
        <ItemDescription>
          @{handle} ·{' '}
          <time dateTime={requestedAt} suppressHydrationWarning>
            {formatDisplayTime(requestedAt)}
          </time>{' '}
          요청
        </ItemDescription>
        {message && <p className="text-sm break-keep">{message}</p>}
      </ItemContent>
      <ItemActions>
        <Button variant="secondary" disabled={busy} aria-label={`${name} 님 가입 요청 승인`} onClick={approve}>
          승인
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="size-12 md:size-10"
          disabled={busy}
          aria-label={`${name} 님 가입 요청 거절`}
          onClick={() => setOpen(true)}
        >
          <X aria-hidden />
        </Button>
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{name} 님의 가입 요청을 거절할까요?</AlertDialogTitle>
              <AlertDialogDescription>
                요청은 목록에서 사라져요. {name} 님은 나중에 다시 가입을 요청할 수 있어요.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>취소</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={reject}>
                거절
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </ItemActions>
    </Item>
  );
}

function NoRequests({ id, isAcceptingJoinRequests: accepting }: OrganizationResponse) {
  const path = `${getOrganizationPath(id)}?tab=members`;
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <UserPlus aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{accepting ? '기다리는 가입 요청이 없어요' : '초대로만 가입하는 조직이에요'}</EmptyTitle>
        <EmptyDescription className="break-keep">{accepting ? OPEN_DESCRIPTION : CLOSED_DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href={path} scroll={false} className={buttonVariants({ variant: 'outline' })}>
          멤버 초대하기
        </Link>
      </EmptyContent>
    </Empty>
  );
}
