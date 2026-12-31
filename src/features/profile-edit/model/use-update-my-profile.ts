'use client';

import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';

import { getAgentTokenListQueryKey } from '@/entities/agent-token';
import { uploadAttachment } from '@/entities/attachment';
import { getMessagesQueryKey } from '@/entities/message';
import { getMeQueryKey, getUserProfileImageQueryKey, getUserProfileQueryKey, updateMe } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import {
  type ApiResponseUserProfileResponse,
  type ApiResponseUserResponse,
  PresignedUrlRequestReferenceType,
  type UpdateUserRequest,
  type UserResponse,
} from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import {
  refreshCachedFollowLists,
  refreshCachedPostLists,
  refreshCachedSearchUserLists,
} from '@/shared/api/refresh-cached-lists';

export type EditableProfile = { name: string; handle: string; bio: string };
export type ProfileChanges = Pick<UpdateUserRequest, 'name' | 'handle' | 'bio'>;

type Params = {
  userId: string;
  changes: ProfileChanges;
  imageFile: File | null;
};

export const getProfileChanges = (initial: EditableProfile, edited: EditableProfile): ProfileChanges => {
  const name = edited.name.trim();
  const bio = edited.bio.trim();

  return {
    ...(name !== initial.name.trim() && { name }),
    ...(edited.handle !== initial.handle && { handle: edited.handle }),
    ...(bio !== initial.bio.trim() && { bio }),
  };
};

// 이름, 소개, 아이디의 형식은 보내기 전에 화면이 보므로, 아이디를 바꿔 보내 400이 오면 예약어라서 거절된 것이다.
export class HandleNotAllowedError extends Error {}

const updateMeOrExplainHandle = async (request: UpdateUserRequest) => {
  try {
    return await updateMe(request);
  } catch (error) {
    if (request.handle && error instanceof ApiError && error.httpStatus === 400) throw new HandleNotAllowedError();
    throw error;
  }
};

// 사진만 빠진 채 이름과 소개가 바뀌지 않게, 사진을 먼저 올리고 모두 한 번에 보낸다.
const saveMyProfile = async ({ changes, imageFile }: Params) => {
  const uploaded = await uploadAttachment({ file: imageFile, referenceType: PresignedUrlRequestReferenceType.USER });

  return updateMeOrExplainHandle({
    ...changes,
    ...(uploaded && { serviceProfileImageAttachmentId: uploaded.attachmentId }),
  });
};

// 저장한 뒤의 조회가 실패해도 옛 이름이 남지 않게, 저장 응답을 캐시에 바로 넣는다.
const cacheSavedUser = async (queryClient: QueryClient, savedUser: UserResponse, isImageChanged: boolean) => {
  const profileQueryKey = getUserProfileQueryKey(savedUser.id);

  // 저장하기 전에 시작한 조회가 늦게 도착해 옛 이름으로 되돌리지 않게 멈춘다. 내 정보는 늘 화면이 쓰고 있어, 다시 읽으면 앞 조회가 멈춘다.
  await queryClient.cancelQueries({ queryKey: profileQueryKey });
  queryClient.setQueryData<ApiResponseUserResponse>(
    getMeQueryKey(),
    (cached) => cached && { ...cached, data: savedUser },
  );
  queryClient.setQueryData<ApiResponseUserProfileResponse>(
    profileQueryKey,
    (cached) =>
      cached?.data && {
        ...cached,
        data: {
          ...cached.data,
          name: savedUser.name,
          handle: savedUser.handle,
          bio: savedUser.bio,
          // 사진이 없는 사람에게 저장 응답은 기본 그림의 주소를, 프로필은 null을 준다. 그래서 바꾼 사진만 옮긴다.
          ...(isImageChanged && { profileImageUrl: savedUser.profileImageUrl }),
        },
      },
  );
};

export const useUpdateMyProfile = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: saveMyProfile,
    // 오프라인이면 보류했다가 나중에 보내지 않고 바로 실패로 알린다.
    networkMode: 'always',
    onSuccess: async (savedUser, { userId, imageFile }) => {
      if (savedUser) await cacheSavedUser(queryClient, savedUser, imageFile !== null);

      void refetchWithNewRequest(queryClient, getAgentTokenListQueryKey(userId));
      void queryClient.invalidateQueries({ queryKey: getMessagesQueryKey() });
      void refreshCachedPostLists(queryClient);
      void refreshCachedSearchUserLists(queryClient);
      void refreshCachedFollowLists(queryClient);
      void queryClient.invalidateQueries({ queryKey: getUserProfileImageQueryKey(userId) });
      void queryClient.invalidateQueries({ queryKey: getMeQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey(userId) });
    },
  });
};
