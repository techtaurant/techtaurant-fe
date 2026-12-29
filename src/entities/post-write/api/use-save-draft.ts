import type { UseMutationOptions } from '@tanstack/react-query';
import { useMutation } from '@tanstack/react-query';

import { ApiError } from '@/shared/api/api-error';
import type { CreatePostRequest } from '@/shared/api/generated';
import { createPostApi, getDraftDetailApi, updatePostApi } from '@/shared/api/generated';

export type EditingDraft = {
  draftSaves?: AbortController;
  id?: string;
  isPublished?: boolean;
  isPublishResultUnknown?: boolean;
  lastSave?: Promise<string | undefined>;
};

type SaveDraftVariables = {
  data: CreatePostRequest;
  editingDraft: EditingDraft;
};

const PUBLISH_WAIT_LIMIT_MS = 15_000;

// BE는 거절하면 500까지로 답하고 아무것도 남기지 않는다. 응답이 없거나 중간 서버가 502 이상으로 답하면 이미 발행됐을 수 있다.
const isRejectedByServer = (error: unknown) => error instanceof ApiError && error.httpStatus <= 500;

// 첫 저장이 끝나야 글의 id가 생기므로, 같은 글의 요청은 앞 요청이 끝난 뒤에 보내 글이 둘이 되지 않게 한다.
const saveDraft = ({ data, editingDraft }: SaveDraftVariables): Promise<string | undefined> => {
  const { draftSaves = new AbortController() } = editingDraft;
  const isPublishing = data.status !== 'DRAFT';
  const requestInit = isPublishing ? undefined : { signal: draftSaves.signal };

  // 앞선 저장의 응답이 오지 않아도 발행이 끝없이 기다리지 않게, 발행을 누른 때부터 한도가 지나면 그 저장을 끊는다.
  if (isPublishing) setTimeout(() => draftSaves.abort(), PUBLISH_WAIT_LIMIT_MS);
  editingDraft.draftSaves = isPublishing ? undefined : draftSaves;

  const save = async () => {
    if (editingDraft.id) await updatePostApi(editingDraft.id, data, requestInit);
    else editingDraft.id = (await createPostApi(data, requestInit)).data?.id;

    if (isPublishing) editingDraft.isPublished = true;
    return editingDraft.id;
  };

  const currentSave = (editingDraft.lastSave ?? Promise.resolve()).then(save, save);
  editingDraft.lastSave = currentSave;
  // 발행이 끊은 저장은 실패로 알리지 않고, 뒤따른 발행이 거절됐을 때만 다시 보내 내용을 남긴다.
  return currentSave.catch((error) => {
    if (isPublishing && !isRejectedByServer(error)) editingDraft.isPublishResultUnknown = true;
    if (!requestInit?.signal.aborted) throw error;

    return editingDraft.lastSave?.catch((publishError) => {
      if (!isRejectedByServer(publishError)) throw publishError;
      return saveDraft({ data, editingDraft });
    });
  });
};

export const hasDraft = async (draftId: string) =>
  Boolean(await getDraftDetailApi(draftId).catch((error) => !(error instanceof ApiError && error.httpStatus === 404)));

type SaveDraftOptions = Pick<
  UseMutationOptions<string | undefined, Error, SaveDraftVariables>,
  'mutationKey' | 'onSuccess'
>;

export const useSaveDraft = (options?: SaveDraftOptions) => {
  return useMutation({ mutationFn: saveDraft, ...options });
};
