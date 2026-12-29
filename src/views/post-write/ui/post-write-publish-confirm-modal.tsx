'use client';

import { overlay } from 'overlay-kit';
import { useEffect, useState } from 'react';

import { CreatePostRequestStatus } from '@/shared/api/generated';
import { Button } from '@/shared/ui/legacy-button';
import { Modal } from '@/shared/ui/modal';
import { registerConfirm } from '@/views/post-write/model/left-posts';
import type { PostVisibility } from '@/views/post-write/model/post-visibility';
import { usePublishAction } from '@/views/post-write/model/use-publish-action';
import type { EditingPost } from '@/views/post-write/model/use-save-draft-action';

type Props = {
  editingPost: EditingPost;
  isOpen: boolean;
  onClose: () => void;
  overlayId: string;
};

const PUBLISH_CONFIRM_TITLE = '게시물을 발행할까요?';
const PUBLISH_CONFIRM_ACTION = '발행하기';
const PUBLISH_PENDING_ACTION = '발행 중...';
const PUBLISH_CANCEL_ACTION = '취소';
const VISIBILITY_PUBLIC_TITLE = '공개';
const VISIBILITY_PUBLIC_DESCRIPTION = '모든 사용자가 이 게시물을 볼 수 있어요.';
const VISIBILITY_PRIVATE_TITLE = '비공개';
const VISIBILITY_PRIVATE_DESCRIPTION = '나만 볼 수 있어요.';

export function PostWritePublishConfirmModal({ editingPost, isOpen, onClose, overlayId }: Props) {
  const [visibility, setVisibility] = useState<PostVisibility>(CreatePostRequestStatus.PUBLISHED);

  const isPublicSelected = visibility === CreatePostRequestStatus.PUBLISHED;
  const isPrivateSelected = visibility === CreatePostRequestStatus.PRIVATE;

  const { isPublishing, publish } = usePublishAction(editingPost);

  const [openedConfirm] = useState(() => ({ close: () => overlay.unmount(overlayId), editingPost }));
  useEffect(() => registerConfirm(openedConfirm), [openedConfirm]);

  const handleModalClose = () => {
    if (isPublishing) return;
    onClose();
  };

  const handlePublicSelect = () => {
    setVisibility(CreatePostRequestStatus.PUBLISHED);
  };

  const handlePrivateSelect = () => {
    setVisibility(CreatePostRequestStatus.PRIVATE);
  };

  const handlePublishClick = () => {
    publish(visibility, { onSuccess: onClose });
  };

  return (
    <Modal
      id={overlayId}
      isOpen={isOpen}
      onClose={handleModalClose}
      className="max-w-lg rounded-2xl border-0 p-6 shadow-xl"
    >
      <h2 className="text-foreground text-xl font-semibold">{PUBLISH_CONFIRM_TITLE}</h2>

      <div className="mt-5 flex flex-col gap-3">
        <Button
          variant={isPublicSelected ? 'primarySurface' : 'outline'}
          className="h-auto w-full flex-col items-start gap-1 rounded-xl p-4 text-left"
          onClick={handlePublicSelect}
        >
          <span className="text-base font-semibold">{VISIBILITY_PUBLIC_TITLE}</span>
          <span className="text-sm font-normal opacity-80">{VISIBILITY_PUBLIC_DESCRIPTION}</span>
        </Button>

        <Button
          variant={isPrivateSelected ? 'primarySurface' : 'outline'}
          className="h-auto w-full flex-col items-start gap-1 rounded-xl p-4 text-left"
          onClick={handlePrivateSelect}
        >
          <span className="text-base font-semibold">{VISIBILITY_PRIVATE_TITLE}</span>
          <span className="text-sm font-normal opacity-80">{VISIBILITY_PRIVATE_DESCRIPTION}</span>
        </Button>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <Button
          variant="neutral"
          className="h-10 px-5 font-semibold"
          disabled={isPublishing}
          onClick={handleModalClose}
        >
          {PUBLISH_CANCEL_ACTION}
        </Button>
        <Button
          variant="primarySurface"
          className="h-10 px-5 font-semibold"
          disabled={isPublishing}
          onClick={handlePublishClick}
        >
          {isPublishing ? PUBLISH_PENDING_ACTION : PUBLISH_CONFIRM_ACTION}
        </Button>
      </div>
    </Modal>
  );
}
