'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import type { EditingDraft } from '@/entities/post-write';

export const PUBLISH_MUTATION_KEY = ['publish-post'];

const isSamePost = (post: EditingDraft, otherPost: EditingDraft) =>
  post === otherPost || (!!post.id && post.id === otherPost.id);

export const isPublishRequested = (queryClient: QueryClient, editingPost: EditingDraft) =>
  queryClient.isMutating({
    mutationKey: PUBLISH_MUTATION_KEY,
    predicate: ({ state }) => isSamePost((state.variables as { editingDraft: EditingDraft }).editingDraft, editingPost),
  }) > 0;

type PublishState = 'idle' | 'publishing' | 'resultUnknown';

export const usePublishState = (getEditingPost: () => EditingDraft) => {
  const queryClient = useQueryClient();

  const subscribe = (onChange: () => void) => queryClient.getMutationCache().subscribe(onChange);
  const getPublishState = (): PublishState => {
    const editingPost = getEditingPost();

    // 발행한 뒤 글 화면으로 옮겨질 때까지도 발행 중으로 본다. 그사이 고친 내용은 발행한 글에도 임시 저장에도 남지 않는다.
    if (editingPost.isPublished || isPublishRequested(queryClient, editingPost)) return 'publishing';
    return editingPost.isPublishResultUnknown ? 'resultUnknown' : 'idle';
  };

  return useSyncExternalStore(subscribe, getPublishState, () => 'idle');
};
