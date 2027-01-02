'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useDeleteMyBannedUser, useGetMe } from '@/entities/user';
import { applyUserBlockState } from '@/features/user-block/lib/apply-user-block-state';
import { ApiError } from '@/shared/api/api-error';

const ALREADY_UNBLOCKED_STATUS_CODE = 1005;

const isAlreadyUnblockedError = (error: unknown) =>
  error instanceof ApiError && error.customStatusCode === ALREADY_UNBLOCKED_STATUS_CODE;

type Params = {
  userId: string;
  onError: () => void;
};

export const useUserUnblock = ({ userId, onError }: Params) => {
  const queryClient = useQueryClient();
  const { data: me } = useGetMe();
  const { mutateAsync: deleteMyBannedUser } = useDeleteMyBannedUser();
  // 조회 라이브러리의 isPending은 한 박자 늦게 바뀌어, 빠르게 두 번 누르면 요청이 두 번 나간다.
  const [isUnblocking, setIsUnblocking] = useState(false);

  const unblockUser = async () => {
    if (isUnblocking) return;
    setIsUnblocking(true);

    try {
      // mutate에 넘긴 콜백은 응답 전에 화면을 떠나면 불리지 않는다.
      await deleteMyBannedUser({ targetUserId: userId }).catch((error: unknown) => {
        // 다른 탭에서 이미 풀었으면 바라던 상태다. 푼 것과 똑같이 화면을 맞춘다.
        if (!isAlreadyUnblockedError(error)) throw error;
      });
      await applyUserBlockState(queryClient, { userId, myUserId: me?.id, isBanned: false });
    } catch {
      onError();
    }
    setIsUnblocking(false);
  };

  return { isUnblocking, unblockUser };
};
