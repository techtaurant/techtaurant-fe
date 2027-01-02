'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { getDraftDetailQueryKey, useSaveDraft } from '@/entities/post-write';
import { getUserProfileQueryKey, useGetMe } from '@/entities/user';
import { refreshCachedPostLists } from '@/shared/api/refresh-cached-lists';
import { getPostPath } from '@/shared/config/navigation';
import { toast } from '@/shared/ui/toast';
import { buildCreatePostRequest } from '@/views/post-write/lib/build-create-post-request';
import type { PostDraft } from '@/views/post-write/model/post-draft';
import type { PostVisibility } from '@/views/post-write/model/post-visibility';
import { useDraftIdSearchParam } from '@/views/post-write/model/use-draft-id-search-param';

const PUBLISH_FAILED_MESSAGE = '발행하지 못했어요. 잠시 후 다시 시도해주세요.';

export const usePublishAction = () => {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { draftId } = useDraftIdSearchParam();
  const { data: me } = useGetMe();
  const publishMutation = useSaveDraft();

  const isPublishing = publishMutation.isPending;

  const applyPublishResult = async (publishedPostId?: string) => {
    const invalidateQueries = [refreshCachedPostLists(queryClient)];

    if (publishedPostId) {
      invalidateQueries.push(queryClient.invalidateQueries({ queryKey: getDraftDetailQueryKey(publishedPostId) }));
    }

    if (me) {
      invalidateQueries.push(queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey(me.id) }));
    }

    await Promise.all(invalidateQueries);

    if (!publishedPostId) return;

    router.push(getPostPath(publishedPostId));
  };

  const publish = (draft: PostDraft, status: PostVisibility, { onSuccess }: { onSuccess?: () => void } = {}) => {
    publishMutation.mutate(
      {
        data: buildCreatePostRequest(draft, status),
        draftId,
      },
      {
        onSuccess: async (publishedPostId) => {
          await applyPublishResult(publishedPostId);
          onSuccess?.();
        },
        onError: () => toast.error(PUBLISH_FAILED_MESSAGE),
      },
    );
  };

  return { isPublishing, publish };
};
