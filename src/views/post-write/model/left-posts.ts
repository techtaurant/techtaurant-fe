import type { QueryClient } from '@tanstack/react-query';

import type { EditingDraft } from '@/entities/post-write';
import { isPublishRequested, isSamePost } from '@/views/post-write/model/use-publish-state';
import type { EditingPost } from '@/views/post-write/model/use-save-draft-action';

type OpenedConfirm = { close: () => void; editingPost: EditingPost; isLeft?: boolean };

const openedConfirms = new Set<OpenedConfirm>();

export const registerConfirm = (confirm: OpenedConfirm) => {
  openedConfirms.add(confirm);
  return () => {
    openedConfirms.delete(confirm);
  };
};

export const leavePost = (leftPost: EditingPost) => {
  leftPost.showDraft = undefined;
  openedConfirms.forEach((confirm) => {
    if (confirm.editingPost === leftPost) confirm.isLeft = true;
  });
};

// 떠난 글이 앞 창에 있거나 저장되는 중이면, 다시 연 편집기가 그 글을 이어 써서 두 편집기의 저장이 엇갈리지 않게 한다.
export const findLeftPost = (queryClient: QueryClient, postId?: string) => {
  if (!postId) return undefined;

  const savingPosts = queryClient
    .getMutationCache()
    .findAll({ status: 'pending' })
    .map(({ state }) => (state.variables as { editingDraft?: EditingPost } | undefined)?.editingDraft);
  const confirmingPosts = [...openedConfirms].map(({ editingPost }) => editingPost);

  return [...savingPosts, ...confirmingPosts].find((editingPost) => editingPost?.id === postId);
};

// 앞 창을 열 때와 지금 보이는 내용이 다를 수 있으므로, 같은 글을 다시 열면 앞 창을 닫아 발행을 다시 확인하게 한다.
export const closeLeftConfirms = (queryClient: QueryClient, openedPost: EditingDraft) =>
  openedConfirms.forEach(({ close, editingPost, isLeft }) => {
    const isReopened = isLeft && isSamePost(editingPost, openedPost);
    if (isReopened && !isPublishRequested(queryClient, editingPost)) close();
  });
