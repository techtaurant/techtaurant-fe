'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getMessagesQueryKey } from '@/entities/message';
import { getPostListQueryKey } from '@/entities/post-list';
import { getMeQueryKey, getUserProfileImageQueryKey, getUserProfileQueryKey, updateMe } from '@/entities/user';
import type { UpdateUserRequest } from '@/shared/api/generated';

export type ProfileChanges = Pick<UpdateUserRequest, 'name' | 'bio'>;

type Params = {
  userId: string;
  changes: ProfileChanges;
};

export const getProfileChanges = (saved: ProfileChanges, edited: ProfileChanges): ProfileChanges => ({
  ...(edited.name !== saved.name && { name: edited.name }),
  ...(edited.bio !== saved.bio && { bio: edited.bio }),
});

export const useUpdateMyProfile = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ changes }: Params) => updateMe(changes),
    onSuccess: async (_, { userId }) => {
      // 목록은 여러 쪽일 수 있어 기다리지 않는다. 창을 바로 다시 열어도 저장된 값이 보이도록 내 정보와 프로필만 기다린다.
      void queryClient.invalidateQueries({ queryKey: getMessagesQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getPostListQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getUserProfileImageQueryKey(userId) });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getMeQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getUserProfileQueryKey(userId) }),
      ]);
    },
  });
};
