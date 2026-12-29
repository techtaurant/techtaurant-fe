'use client';

import { Ellipsis, UserX } from 'lucide-react';
import { useState } from 'react';

import { useEnsureLoggedIn, useGetMe, UserBlockConfirmDialog } from '@/entities/user';
import { useUserBlock } from '@/features/user-block';
import { Button } from '@/shared/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu';
import { toast } from '@/shared/ui/toast';

type Props = {
  userId: string;
  userName: string;
};

export function UserProfileMoreMenu({ userId, userName }: Props) {
  const [isBlockDialogOpen, setIsBlockDialogOpen] = useState(false);
  const { data: me, isPending: isAuthPending } = useGetMe();
  const ensureLoggedIn = useEnsureLoggedIn();
  const { blockUser, isPending: isBlocking } = useUserBlock({
    userId,
    onSuccess: () => {
      setIsBlockDialogOpen(false);
      toast(`${userName}님을 차단했어요`, { icon: <UserX aria-hidden className="size-4" /> });
    },
    onError: () => toast.error(`${userName}님을 차단하지 못했어요. 잠시 후 다시 시도해 주세요.`),
  });

  // 누구인지 알기 전에 보이면 내 프로필에도 잠깐 나타난다.
  if (isAuthPending || me?.id === userId) return null;

  const openBlockDialog = () => {
    if (ensureLoggedIn()) setIsBlockDialogOpen(true);
  };

  return (
    <>
      {/* 44px 버튼이 줄의 높이를 늘리지 않고 점이 오른쪽 끝에 맞도록, 버튼을 감싼 자리를 안쪽 여백만큼 당긴다. */}
      <div className="-my-3 -mr-3 ml-auto flex">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label="더 보기" />}>
            <Ellipsis aria-hidden className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem variant="destructive" onClick={openBlockDialog}>
              <UserX aria-hidden />
              차단하기
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {/* 메뉴 안에 두면 메뉴가 닫힐 때 창도 사라진다. */}
      <UserBlockConfirmDialog
        open={isBlockDialogOpen}
        isBlocking={isBlocking}
        onOpenChange={setIsBlockDialogOpen}
        onConfirm={blockUser}
      />
    </>
  );
}
