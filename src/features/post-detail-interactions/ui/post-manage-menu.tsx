'use client';

import { Ellipsis, Globe, Lock, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';

import { useGetMe } from '@/entities/user';
import { usePostDetailVisibility } from '@/features/post-detail-interactions/model/use-post-detail-visibility';
import { PostDeleteDialog } from '@/features/post-detail-interactions/ui/post-delete-dialog';
import { type PostDetailResponse, PostDetailResponseStatus } from '@/shared/api/generated';
import { getPostEditPath } from '@/shared/config/navigation';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { toast } from '@/shared/ui/toast';

const MADE_PRIVATE_MESSAGE = '비공개로 전환했어요.';
const MADE_PUBLIC_MESSAGE = '공개로 전환했어요.';
const VISIBILITY_UPDATE_FAILED_MESSAGE = '전환하지 못했어요. 잠시 후 다시 시도해주세요.';

export type PostManageMenuProps = {
  post: Pick<PostDetailResponse, 'id' | 'title' | 'status' | 'author' | 'organization' | 'canEdit' | 'canDelete'>;
  onDeleted: () => void;
};

export function PostManageMenu({ post, onDeleted }: PostManageMenuProps) {
  const { data: me } = useGetMe();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const isPrivate = post.status === PostDetailResponseStatus.PRIVATE;
  const { isVisibilityUpdating, toggleVisibility } = usePostDetailVisibility({
    onError: () => toast.error(VISIBILITY_UPDATE_FAILED_MESSAGE),
    onSuccess: () => toast.success(isPrivate ? MADE_PUBLIC_MESSAGE : MADE_PRIVATE_MESSAGE),
    isPrivate,
    postId: post.id,
  });

  const { canEdit, canDelete } = post;
  // 내 id를 알아야 관리자로 지우는지 알 수 있으므로, 그 전에는 버튼을 두지 않는다.
  if (!me || (!canEdit && !canDelete)) return null;

  const isDeletingAsAdmin = Boolean(post.organization) && post.author.id !== me.id;

  const handleVisibilityClick = () => {
    if (!isVisibilityUpdating) toggleVisibility();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger ref={triggerRef} render={<Button variant="ghost" size="icon" aria-label="글 관리" />}>
          <Ellipsis aria-hidden className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {canEdit && (
            <DropdownMenuItem render={<Link href={getPostEditPath(post.id)} />}>
              <Pencil aria-hidden />글 수정
            </DropdownMenuItem>
          )}
          {canEdit && canDelete && (
            <>
              <DropdownMenuItem onClick={handleVisibilityClick}>
                {isPrivate ? <Globe aria-hidden /> : <Lock aria-hidden />}
                {isPrivate ? '공개로 전환' : '비공개로 전환'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {canDelete && (
            <DropdownMenuItem variant="destructive" onClick={() => setIsDeleteDialogOpen(true)}>
              <Trash2 aria-hidden />
              {isDeletingAsAdmin ? '관리자로 글 삭제' : '글 삭제'}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <PostDeleteDialog
        post={post}
        isDeletingAsAdmin={isDeletingAsAdmin}
        isOpen={isDeleteDialogOpen}
        finalFocusRef={triggerRef}
        onOpenChange={setIsDeleteDialogOpen}
        onDeleted={onDeleted}
      />
    </>
  );
}
