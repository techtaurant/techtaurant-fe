'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useBanUser, useGetMe } from '@/entities/user';
import { applyUserBlockState } from '@/features/user-block/lib/apply-user-block-state';

type Params = {
  userId: string;
  onSuccess: () => void;
  onError: () => void;
};

export const useUserBlock = ({ userId, onSuccess, onError }: Params) => {
  const queryClient = useQueryClient();
  const { data: me } = useGetMe();
  // 오프라인이면 보류했다가 나중에 보내지 않고 바로 실패로 알린다. 보류하는 동안에는 확인 창을 닫을 수 없다.
  const { mutateAsync: banUser } = useBanUser({ mutation: { networkMode: 'always' } });
  // 조회 라이브러리의 isPending은 한 박자 늦게 바뀌어, 빠르게 두 번 누르면 요청이 두 번 나간다.
  const [isPending, setIsPending] = useState(false);

  const blockUser = async () => {
    if (!me || me.id === userId || isPending) return;
    setIsPending(true);

    try {
      // mutate에 넘긴 콜백은 응답 전에 화면을 떠나면 불리지 않는다.
      await banUser({ targetUserId: userId });
      await applyUserBlockState(queryClient, { userId, myUserId: me.id, isBanned: true });
      onSuccess();
    } catch {
      onError();
    }
    setIsPending(false);
  };

  return { blockUser, isPending };
};
