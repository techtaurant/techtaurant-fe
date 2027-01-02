'use client';

import { useRef } from 'react';

import { BannedUsersContent } from '@/features/setting/ui/banned-users-content';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function BannedUsersDialog({ open, onOpenChange }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* 첫 버튼인 "차단 해제"에 포커스가 가면, 메뉴에서 길게 누른 Enter가 곧바로 차단을 푼다. */}
      <DialogContent
        ref={dialogRef}
        initialFocus={dialogRef}
        showCloseButton={false}
        className="flex max-h-11/12 flex-col"
      >
        <DialogHeader>
          <DialogTitle>차단한 계정</DialogTitle>
        </DialogHeader>
        <div className="h-100 min-h-0 overflow-y-auto">
          <BannedUsersContent />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" className="min-h-11" />}>닫기</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
