'use client';

import { Ellipsis } from 'lucide-react';
import { useRef, useState } from 'react';

import { useRemoveOrganizationMember } from '@/features/organization-member/model/use-remove-organization-member';
import { useUpdateOrganizationMemberRole } from '@/features/organization-member/model/use-update-organization-member-role';
import type { OrganizationMemberResponse } from '@/shared/api/generated';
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
import { Button } from '@/shared/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu';

const PROMOTE = '관리자로 바꾸기';
const DEMOTE = '멤버로 바꾸기';
const REMOVE = '내보내기';
const DEMOTE_TITLE = '내 역할을 멤버로 바꿀까요?';
const DEMOTE_DESCRIPTION = '조직을 관리할 수 없게 돼요. 다시 관리자가 되려면 다른 관리자가 바꿔 줘야 해요.';

type Props = { organizationId: string; member: OrganizationMemberResponse; isMe: boolean };

export function OrganizationMemberMenu({ organizationId, member, isMe }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { busy, run: update } = useUpdateOrganizationMemberRole(organizationId, member, close);
  const { run: remove } = useRemoveOrganizationMember(organizationId, member, close);
  const label = member.role === 'ADMIN' ? DEMOTE : PROMOTE;
  const { name } = member.user;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          disabled={busy}
          render={<Button variant="ghost" size="icon-touch" aria-label={`${name} 님 관리`} />}
        >
          <Ellipsis aria-hidden className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={() => (isMe ? setOpen(true) : update())}>{label}</DropdownMenuItem>
          {!isMe && (
            <DropdownMenuItem variant="destructive" onClick={() => setOpen(true)}>
              {REMOVE}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <AlertDialogContent finalFocus={trigger}>
          <AlertDialogHeader>
            <AlertDialogTitle className="wrap-anywhere break-keep">
              {isMe ? DEMOTE_TITLE : `${name} 님을 조직에서 내보낼까요?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {isMe ? DEMOTE_DESCRIPTION : `${name} 님이 쓴 조직 글은 조직에 남아요.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>취소</AlertDialogCancel>
            <AlertDialogAction
              variant={isMe ? 'default' : 'destructive'}
              disabled={busy}
              onClick={isMe ? update : remove}
            >
              {isMe ? DEMOTE : REMOVE}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
