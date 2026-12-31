'use client';

import { useState } from 'react';

import { useLeaveOrganization } from '@/features/organization-member/model/use-leave-organization';
import type { OrganizationResponse } from '@/shared/api/generated';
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

type Props = { organization: OrganizationResponse; userId: string };

export function LeaveOrganizationButton({ organization, userId }: Props) {
  const [open, setOpen] = useState(false);
  const { leave, isLeaving } = useLeaveOrganization(organization, userId, () => setOpen(false));
  const rejoinGuide = organization.isAcceptingJoinRequests ? '가입 요청이나 초대' : '초대';

  return (
    <>
      <Button variant="outline" disabled={isLeaving} onClick={() => setOpen(true)}>
        나가기
      </Button>
      <AlertDialog open={open} onOpenChange={(next) => !isLeaving && setOpen(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="wrap-anywhere break-keep">{organization.name}에서 나갈까요?</AlertDialogTitle>
            <AlertDialogDescription>
              내가 쓴 조직 글은 조직에 남아요. 다시 들어오려면 {rejoinGuide}가 필요해요.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLeaving}>취소</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={isLeaving} focusableWhenDisabled onClick={leave}>
              나가기
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
