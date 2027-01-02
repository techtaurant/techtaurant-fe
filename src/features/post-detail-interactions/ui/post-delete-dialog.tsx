'use client';

import type { RefObject } from 'react';

import { useDeletePostDetail } from '@/features/post-detail-interactions/model/use-delete-post-detail';
import type { PostDetailResponse } from '@/shared/api/generated';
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
import { toast } from '@/shared/ui/toast';

const DELETED_MESSAGE = '글을 삭제했어요';
const DELETE_FAILED_MESSAGE = '글을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.';

type Props = {
  post: Pick<PostDetailResponse, 'id' | 'title' | 'author'>;
  isDeletingAsAdmin: boolean;
  isOpen: boolean;
  finalFocusRef: RefObject<HTMLButtonElement | null>;
  onOpenChange: (isOpen: boolean) => void;
  onDeleted: () => void;
};

export function PostDeleteDialog({ post, isDeletingAsAdmin, isOpen, finalFocusRef, onOpenChange, onDeleted }: Props) {
  const { deletePost, isPostDeleting } = useDeletePostDetail({
    authorId: post.author.id,
    postId: post.id,
    onError: () => toast.error(DELETE_FAILED_MESSAGE),
    onSuccess: () => {
      onOpenChange(false);
      toast.success(isDeletingAsAdmin ? `글을 삭제하고 ${post.author.name}님에게 알렸어요` : DELETED_MESSAGE);
      onDeleted();
    },
  });

  // 지우는 동안 닫히면 취소된 것으로 보이므로, 결과가 올 때까지 열어 둔다.
  const handleOpenChange = (nextIsOpen: boolean) => {
    if (!isPostDeleting) onOpenChange(nextIsOpen);
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={handleOpenChange}>
      <AlertDialogContent finalFocus={finalFocusRef}>
        <AlertDialogHeader>
          <AlertDialogTitle>이 글을 삭제할까요?</AlertDialogTitle>
          <AlertDialogDescription>
            글과 이 글의 대화가 모든 화면에서 사라지고, 되돌릴 수 없어요.
            {isDeletingAsAdmin && ` 조직 관리자로 삭제하면 작성자 ${post.author.name}님에게 알림이 가요.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <blockquote
          data-testid="delete-post-title"
          className="border-border text-foreground border-l-2 pl-3 text-sm font-bold text-pretty wrap-anywhere"
        >
          {post.title}
        </blockquote>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPostDeleting}>취소</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={isPostDeleting} focusableWhenDisabled onClick={deletePost}>
            삭제
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
