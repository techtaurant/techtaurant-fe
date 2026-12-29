'use client';

import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';

import { getMessagesQueryKey } from '@/entities/message';
import { getPostListQueryKey } from '@/entities/post-list';
import { getMeQueryKey, getUserProfileImageQueryKey, getUserProfileQueryKey, updateMe } from '@/entities/user';
import type {
  ApiResponseUserProfileResponse,
  ApiResponseUserResponse,
  UpdateUserRequest,
  UserResponse,
} from '@/shared/api/generated';

export type EditableProfile = { name: string; bio: string };
export type ProfileChanges = Pick<UpdateUserRequest, 'name' | 'bio'>;

type Params = {
  userId: string;
  changes: ProfileChanges;
};

export const getProfileChanges = (initial: EditableProfile, edited: EditableProfile): ProfileChanges => {
  const name = edited.name.trim();
  const bio = edited.bio.trim();

  return {
    ...(name !== initial.name.trim() && { name }),
    ...(bio !== initial.bio.trim() && { bio }),
  };
};

// 저장한 뒤의 조회가 실패해도 옛 이름이 남지 않게, 저장 응답을 캐시에 바로 넣는다.
const cacheSavedUser = async (queryClient: QueryClient, savedUser: UserResponse) => {
  const profileQueryKey = getUserProfileQueryKey(savedUser.id);

  // 저장하기 전에 시작한 조회가 늦게 도착해 옛 이름으로 되돌리지 않게 멈춘다. 내 정보는 늘 화면이 쓰고 있어, 다시 읽으면 앞 조회가 멈춘다.
  await queryClient.cancelQueries({ queryKey: profileQueryKey });
  queryClient.setQueryData<ApiResponseUserResponse>(
    getMeQueryKey(),
    (cached) => cached && { ...cached, data: savedUser },
  );
  queryClient.setQueryData<ApiResponseUserProfileResponse>(
    profileQueryKey,
    (cached) => cached?.data && { ...cached, data: { ...cached.data, name: savedUser.name, bio: savedUser.bio } },
  );
};

export const useUpdateMyProfile = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ changes }: Params) => updateMe(changes),
    // 오프라인이면 보류했다가 나중에 보내지 않고 바로 실패로 알린다.
    networkMode: 'always',
    onSuccess: async (savedUser, { userId }) => {
      if (savedUser) await cacheSavedUser(queryClient, savedUser);

      void queryClient.invalidateQueries({ queryKey: getMessagesQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getPostListQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getUserProfileImageQueryKey(userId) });
      void queryClient.invalidateQueries({ queryKey: getMeQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey(userId) });
    },
  });
};
