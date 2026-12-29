'use client';

import { overlay } from 'overlay-kit';

import type { EditingPost } from '@/views/post-write/model/use-save-draft-action';
import { PostWritePublishConfirmModal } from '@/views/post-write/ui/post-write-publish-confirm-modal';

export const useOpenPostWritePublishConfirmModal = () => {
  const openPostWritePublishConfirmModal = (editingPost: EditingPost) => {
    return overlay.open(({ overlayId, isOpen, unmount }) => (
      <PostWritePublishConfirmModal editingPost={editingPost} isOpen={isOpen} onClose={unmount} overlayId={overlayId} />
    ));
  };

  return openPostWritePublishConfirmModal;
};
