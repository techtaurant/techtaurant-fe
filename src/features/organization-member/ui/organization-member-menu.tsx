'use client';

import { Ellipsis } from 'lucide-react';
import { useRef, useState } from 'react';

import { useUpdateOrganizationMemberRole } from '@/features/organization-member/model/use-update-organization-member-role';
import type { OrganizationMemberResponse } from '@/shared/api/generated';
import * as Confirm from '@/shared/ui/alert-dialog';
import { Button } from '@/shared/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu';

const PROMOTE = '관리자로 바꾸기';
const DEMOTE = '멤버로 바꾸기';
const TITLE = '내 역할을 멤버로 바꿀까요?';
const DESCRIPTION = '조직을 관리할 수 없게 돼요. 다시 관리자가 되려면 다른 관리자가 바꿔 줘야 해요.';

type Props = { organizationId: string; member: OrganizationMemberResponse; isMe: boolean };

export function OrganizationMemberMenu({ organizationId, member, isMe }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const { busy, update } = useUpdateOrganizationMemberRole(organizationId, member, () => setOpen(false));
  const label = member.role === 'ADMIN' ? DEMOTE : PROMOTE;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          disabled={busy}
          render={<Button variant="ghost" size="icon-touch" aria-label={`${member.user.name} 님 관리`} />}
        >
          <Ellipsis aria-hidden className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={() => (isMe ? setOpen(true) : update())}>{label}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Confirm.AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <Confirm.AlertDialogContent finalFocus={trigger}>
          <Confirm.AlertDialogHeader>
            <Confirm.AlertDialogTitle>{TITLE}</Confirm.AlertDialogTitle>
            <Confirm.AlertDialogDescription>{DESCRIPTION}</Confirm.AlertDialogDescription>
          </Confirm.AlertDialogHeader>
          <Confirm.AlertDialogFooter>
            <Confirm.AlertDialogCancel disabled={busy}>취소</Confirm.AlertDialogCancel>
            <Confirm.AlertDialogAction disabled={busy} onClick={update}>
              {DEMOTE}
            </Confirm.AlertDialogAction>
          </Confirm.AlertDialogFooter>
        </Confirm.AlertDialogContent>
      </Confirm.AlertDialog>
    </>
  );
}
