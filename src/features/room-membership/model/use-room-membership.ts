'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  getMyRoomsQueryKey,
  getRoomDetailQueryKey,
  getRoomListQueryKey,
  getRoomViewerStatesQueryKey,
  useGetRoomViewerStates,
} from '@/entities/room';
import { startGoogleLogin, useEnsureLoggedIn, useGetMe } from '@/entities/user';
import {
  type ApiResponseListRoomViewerStateResponse,
  type ApiResponseRoomResponse,
  joinRoomApi,
  leaveRoomApi,
  muteRoomApi,
  type RoomViewerStateResponse,
  unmuteRoomApi,
} from '@/shared/api/generated';
import { refetchWithNewRequest } from '@/shared/api/refetch-with-new-request';
import { refreshCachedSearchRoomLists } from '@/shared/api/refresh-cached-lists';
import { toast } from '@/shared/ui/toast';

const JOINED_MESSAGE = '방에 참여했어요';
const LEFT_MESSAGE = '방에서 나왔어요. 대화는 계속 볼 수 있어요';
const MUTED_MESSAGE = '이 방의 알림을 껐어요';
const UNMUTED_MESSAGE = '이 방의 알림을 켰어요';
const JOIN_ERROR = '방에 참여하지 못했어요. 잠시 후 다시 시도해 주세요.';
const LEAVE_ERROR = '방에서 나가지 못했어요. 잠시 후 다시 시도해 주세요.';
const MUTE_ERROR = '알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요.';
const UNMUTE_ERROR = '알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.';

type Membership = Pick<RoomViewerStateResponse, 'isJoined' | 'isMuted'>;

const GUEST_MEMBERSHIP: Membership = { isJoined: false, isMuted: false };

export const useRoomMembership = (roomId: string) => {
  const queryClient = useQueryClient();
  const { data: me, isFetched, isPending } = useGetMe();
  const ensureLoggedIn = useEnsureLoggedIn();
  const viewerStatesQuery = useGetRoomViewerStates({ enabled: Boolean(me), roomIds: [roomId] });
  const viewerStatesQueryKey = getRoomViewerStatesQueryKey([roomId]);
  const roomDetailQueryKey = getRoomDetailQueryKey(roomId);
  const membershipMutationKey = ['roomMembership', roomId];
  const joinMutationKey = [...membershipMutationKey, 'join'];
  const muteMutationKey = [...membershipMutationKey, 'mute'];

  const patchViewerState = (change: Partial<Membership>) => {
    queryClient.setQueryData<ApiResponseListRoomViewerStateResponse>(
      viewerStatesQueryKey,
      (response) => response && { ...response, data: response.data?.map((state) => ({ ...state, ...change })) },
    );
  };

  const patchMemberCount = (memberCount: number) => {
    queryClient.setQueryData<ApiResponseRoomResponse>(
      roomDetailQueryKey,
      (response) => response?.data && { ...response, data: { ...response.data, memberCount } },
    );
  };

  // 참여 수는 이미 맞으므로 방 상세는 다시 읽지 않는다.
  const handleSuccess = (message: string) => {
    toast.success(message);
    void queryClient.invalidateQueries({ queryKey: getRoomListQueryKey() });
    void refetchWithNewRequest(queryClient, getMyRoomsQueryKey());
  };

  // 다른 요청이 남았을 때 읽으면 옛 값이 와서 눌러 둔 버튼이 되돌아가 보인다. 끝나는 중인 자신은 아직 세어진다.
  const rereadViewerStatesAfterLastChange = () => {
    if (queryClient.isMutating({ mutationKey: membershipMutationKey }) > 1) return;
    void queryClient.invalidateQueries({ queryKey: viewerStatesQueryKey });
  };

  const { mutate: changeJoin } = useMutation({
    mutationKey: joinMutationKey,
    mutationFn: async (isJoined: boolean) => {
      await (isJoined ? joinRoomApi(roomId) : leaveRoomApi(roomId));
    },
    onMutate: async (isJoined) => {
      // 읽는 중인 옛 답이 바꾼 값을 덮지 않게 먼저 끊는다.
      await Promise.all([
        queryClient.cancelQueries({ queryKey: viewerStatesQueryKey }),
        queryClient.cancelQueries({ queryKey: roomDetailQueryKey }),
      ]);
      const previousMemberCount =
        queryClient.getQueryData<ApiResponseRoomResponse>(roomDetailQueryKey)?.data?.memberCount;

      patchViewerState({ isJoined });
      if (previousMemberCount !== undefined) patchMemberCount(previousMemberCount + (isJoined ? 1 : -1));

      return { previousMemberCount };
    },
    onSuccess: (_response, isJoined) => {
      handleSuccess(isJoined ? JOINED_MESSAGE : LEFT_MESSAGE);
      void refreshCachedSearchRoomLists(queryClient);
    },
    // 그사이 바뀐 방의 다른 값을 덮지 않게 참여 상태와 참여 수만 되돌린다.
    onError: (_error, isJoined, context) => {
      patchViewerState({ isJoined: !isJoined });
      if (context?.previousMemberCount !== undefined) patchMemberCount(context.previousMemberCount);
      toast.error(isJoined ? JOIN_ERROR : LEAVE_ERROR);
    },
    onSettled: rereadViewerStatesAfterLastChange,
  });

  const { mutate: changeMute } = useMutation({
    mutationKey: muteMutationKey,
    mutationFn: async (isMuted: boolean) => {
      await (isMuted ? muteRoomApi(roomId) : unmuteRoomApi(roomId));
    },
    onMutate: async (isMuted) => {
      await queryClient.cancelQueries({ queryKey: viewerStatesQueryKey });
      patchViewerState({ isMuted });
    },
    onSuccess: (_response, isMuted) => handleSuccess(isMuted ? MUTED_MESSAGE : UNMUTED_MESSAGE),
    onError: (_error, isMuted) => {
      patchViewerState({ isMuted: !isMuted });
      toast.error(isMuted ? MUTE_ERROR : UNMUTE_ERROR);
    },
    onSettled: rereadViewerStatesAfterLastChange,
  });

  const membership = me ? viewerStatesQuery.data?.find((state) => state.roomId === roomId) : GUEST_MEMBERSHIP;
  const isChecking = !isFetched || (Boolean(me) && viewerStatesQuery.isPending);

  // 게스트의 재조회도 pending이라 이때는 useEnsureLoggedIn이 로그인을 시작하지 않는다.
  const canChangeMembership = () => {
    if (isFetched && isPending) {
      startGoogleLogin();
      return false;
    }
    return ensureLoggedIn();
  };

  // 요청이 엇갈려 도착하면 화면과 서버가 달라지므로, 끝나기 전에 또 누른 것은 무시한다.
  const toggleJoin = () => {
    if (!membership || queryClient.isMutating({ mutationKey: joinMutationKey }) > 0) return;
    if (canChangeMembership()) changeJoin(!membership.isJoined);
  };

  const toggleMute = () => {
    if (!membership || queryClient.isMutating({ mutationKey: muteMutationKey }) > 0) return;
    if (canChangeMembership()) changeMute(!membership.isMuted);
  };

  return { membership, isChecking, toggleJoin, toggleMute };
};
