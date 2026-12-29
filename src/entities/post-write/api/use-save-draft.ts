import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation } from '@tanstack/react-query';

import { ApiError } from '@/shared/api/api-error';
import type { CreatePostRequest } from '@/shared/api/generated';
import { createPostApi, getDraftDetailApi, getMeApi, updatePostApi } from '@/shared/api/generated';

export type EditingDraft = {
  id?: string;
  isPublished?: boolean;
  lastSave?: Promise<string | undefined>;
  // 서버가 처리했는지 모르는 요청이다. 저절로 저장하면 발행된 글이 임시 저장으로 내려가거나 글이 둘이 된다.
  lostResult?: 'publish' | 'save';
};

type SaveDraftVariables = {
  data: CreatePostRequest;
  editingDraft: EditingDraft;
};

const PUBLISH_WAIT_LIMIT_MS = 15_000;
const ALREADY_PUBLISHED_ERROR = { httpStatus: 409, customStatusCode: 2016 };

// 앞선 저장이 끝나지 않았거나 됐는지 몰라, 요청을 보내지 않고 그만둔 발행이다.
export class PublishPostponedError extends Error {
  constructor(readonly isSavePending: boolean) {
    super();
  }
}

export const isAlreadyPublished = (error: unknown) =>
  error instanceof ApiError && error.customStatusCode === ALREADY_PUBLISHED_ERROR.customStatusCode;

// 500은 저장이 끝난 뒤에도 날 수 있으므로, 4xx로 답했을 때만 아무것도 저장되지 않은 것으로 본다.
const isRejectedByServer = (error: unknown) => error instanceof ApiError && error.httpStatus < 500;

const waitForLastSave = (editingDraft: EditingDraft, isPublishing: boolean) =>
  new Promise<void>((resolve, reject) => {
    // 앞선 저장을 끊고 발행하면, 서버가 그 저장을 늦게 처리할 때 글이 둘이 되거나 발행한 글이 내려간다.
    if (isPublishing) setTimeout(() => reject(new PublishPostponedError(true)), PUBLISH_WAIT_LIMIT_MS);

    editingDraft.lastSave?.then(
      () => resolve(),
      (error) => {
        if (editingDraft.id || isRejectedByServer(error)) resolve();
        else reject(isPublishing ? new PublishPostponedError(false) : error);
      },
    );
  });

const getPublishResult = async (error: unknown, { content, status, title }: CreatePostRequest, id?: string) => {
  if (isRejectedByServer(error)) return 'rejected';

  // 이 조회는 발행된 글도 돌려주므로 status로 가린다.
  const post = id && (await getDraftDetailApi(id).catch(() => undefined))?.data;
  if (!post) return 'unknown';
  if (post.status === status && post.title === title && post.content === content) return 'published';

  // 500은 서버가 처리를 마치고 답한 것이라 조회한 상태를 믿는다. 그 밖에는 조회한 뒤에 늦은 발행이 처리될 수 있다.
  const isProcessed = error instanceof ApiError && error.httpStatus === 500;
  return isProcessed && post.status === 'DRAFT' ? 'rejected' : 'unknown';
};

const sendSave = async (editingDraft: EditingDraft, data: CreatePostRequest) => {
  const { id, lostResult } = editingDraft;
  if (!id) {
    editingDraft.id = (await createPostApi(data)).data?.id;
    editingDraft.lostResult = undefined;
    return;
  }

  if (data.status === 'DRAFT' && lostResult) {
    const { data: post } = await getDraftDetailApi(id);
    if (post?.status !== 'DRAFT') throw new ApiError(ALREADY_PUBLISHED_ERROR);
  }
  await updatePostApi(id, data);
};

// 첫 저장이 끝나야 글의 id가 생기므로, 같은 글의 요청은 앞 요청이 끝난 뒤에 보내 글이 둘이 되지 않게 한다.
const saveDraft = async ({ data, editingDraft }: SaveDraftVariables) => {
  const { lastSave } = editingDraft;
  const isPublishing = data.status !== 'DRAFT';

  const save = async () => {
    try {
      await sendSave(editingDraft, data);
    } catch (error) {
      const publishResult = isPublishing && (await getPublishResult(error, data, editingDraft.id));

      if (publishResult !== 'published') {
        if (publishResult === 'unknown' || isAlreadyPublished(error)) editingDraft.lostResult = 'publish';
        else if (!isPublishing && !editingDraft.id && !isRejectedByServer(error)) editingDraft.lostResult = 'save';
        throw error;
      }
    }

    if (isPublishing) editingDraft.isPublished = true;
    return editingDraft.id;
  };

  const currentSave = lastSave ? waitForLastSave(editingDraft, isPublishing).then(save) : save();
  editingDraft.lastSave = currentSave;
  let unfinishedSave: EditingDraft['lastSave'];
  try {
    return await currentSave;
  } catch (error) {
    if (error instanceof PublishPostponedError && error.isSavePending) unfinishedSave = lastSave;
    throw error;
  } finally {
    if (editingDraft.lastSave === currentSave) editingDraft.lastSave = unfinishedSave;
  }
};

// 404는 다른 계정으로 바뀌었을 때도 오므로, 글을 쓴 계정이 그대로일 때만 지워진 글로 본다.
export const isDeletedDraft = async (draftId: string, writerId?: string) => {
  const [draft, me] = await Promise.allSettled([getDraftDetailApi(draftId), getMeApi()]);
  const isNotFound = draft.status === 'rejected' && draft.reason instanceof ApiError && draft.reason.httpStatus === 404;

  return isNotFound && me.status === 'fulfilled' && !!writerId && me.value.data?.id === writerId;
};

type SaveDraftOptions = Pick<
  UseMutationOptions<string | undefined, Error, SaveDraftVariables>,
  'mutationKey' | 'onSuccess'
>;

export const useSaveDraft = (options?: SaveDraftOptions) => {
  return useMutation({ mutationFn: saveDraft, ...options });
};
