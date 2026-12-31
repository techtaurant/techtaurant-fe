'use client';

import { useSearchParams } from 'next/navigation';

import { useGetDraftDetail } from '@/entities/post-write';
import { useGetMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { getSearchParamValue } from '@/shared/lib/search-params';
import { useDraftIdSearchParam } from '@/views/post-write/model/use-draft-id-search-param';

const EDIT_POST_ID_SEARCH_PARAM_KEY = 'postId';

export const useEditPostId = () => getSearchParamValue(useSearchParams(), EDIT_POST_ID_SEARCH_PARAM_KEY);

function getEditBlock(postId: string, query: ReturnType<typeof useGetDraftDetail>) {
  if (!postId) return 'missing';
  if (!query.isFetchedAfterMount || query.isPending) return 'loading';
  const { error, data } = query;
  if (error instanceof ApiError && (error.httpStatus === 404 || error.httpStatus === 410)) return 'missing';
  if (!query.isSuccess || !data || data.id !== postId) return 'failed';
  if (data.status !== 'PUBLISHED' && data.status !== 'PRIVATE') return 'missing';
  if (data.canEdit !== true) return 'forbidden';
}

export const useSavedDraft = (editPostId?: string) => {
  const { draftId } = useDraftIdSearchParam();
  const { data: me } = useGetMe();
  const isEditMode = editPostId !== undefined;
  const query = useGetDraftDetail({
    postId: editPostId ?? draftId,
    refetchOnMount: isEditMode ? 'always' : true,
  });
  const editBlock = isEditMode ? getEditBlock(editPostId, query) : undefined;
  const isDraftNotFound = query.error instanceof ApiError && query.error.httpStatus === 404;
  const isOtherAuthorDraft = !isEditMode && !!query.data && !!me && query.data.author.id !== me.id;

  return {
    editPostId,
    editBlock,
    refetch: query.refetch,
    isFetching: query.isFetching,
    isEditMode,
    savedDraft: editBlock || isOtherAuthorDraft ? undefined : query.data,
    shouldResetToNewPost: !isEditMode && (isDraftNotFound || isOtherAuthorDraft),
  };
};
