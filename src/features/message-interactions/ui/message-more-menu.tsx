'use client';

import { Ellipsis, Link2, UserX } from 'lucide-react';
import { useState } from 'react';

import { getMessagePath, type MessageResponse } from '@/entities/message';
import { UserBlockConfirmDialog } from '@/entities/user';
import { copyMessageLink } from '@/features/message-interactions/lib/copy-message-link';
import { useMessageAuthorBlock } from '@/features/message-interactions/model/use-message-author-block';
import { Button } from '@/shared/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu';

type Props = {
  message: MessageResponse;
  rootMessage?: MessageResponse;
};

export function MessageMoreMenu({ message, rootMessage }: Props) {
  const [isBlockDialogOpen, setIsBlockDialogOpen] = useState(false);
  const { canBlockAuthor, isBlocking, blockAuthor } = useMessageAuthorBlock({
    author: message.author,
    onBlocked: () => setIsBlockDialogOpen(false),
  });

  return (
    <>
      {/* 40px 버튼이 머리 줄의 높이를 늘리지 않도록 버튼을 감싼 자리를 안쪽 여백만큼 당긴다. */}
      <div className="-my-2.5 -mr-2.5 ml-auto flex">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="더 보기" />}>
            <Ellipsis aria-hidden className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => copyMessageLink(getMessagePath(message, rootMessage))}>
              <Link2 aria-hidden />
              메시지 링크 복사
            </DropdownMenuItem>
            {canBlockAuthor && (
              <DropdownMenuItem variant="destructive" onClick={() => setIsBlockDialogOpen(true)}>
                <UserX aria-hidden />이 사용자 차단하기
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {/* 메뉴 안에 두면 메뉴가 닫힐 때 창도 사라진다. */}
      {canBlockAuthor && (
        <UserBlockConfirmDialog
          open={isBlockDialogOpen}
          isBlocking={isBlocking}
          onOpenChange={setIsBlockDialogOpen}
          onConfirm={blockAuthor}
        />
      )}
    </>
  );
}
