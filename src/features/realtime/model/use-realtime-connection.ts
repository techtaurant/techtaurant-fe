'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { getMeQueryKey, useGetMe } from '@/entities/user';
import { applyRealtimeEvent } from '@/features/realtime/lib/apply-realtime-event';
import { useIsTabActive } from '@/features/realtime/model/use-is-tab-active';
import { ApiError } from '@/shared/api/api-error';
import { openEventStream } from '@/shared/api/event-stream';
import { getGetMeApiQueryOptions, getGetMyUnreadNotificationCountApiQueryOptions } from '@/shared/api/generated';

const EVENT_NAMES = ['connected', 'heartbeat', 'notification-unread-count-changed', 'room-unread-count-changed'];
const MIN_RETRY_DELAY = 1000;
const MAX_RETRY_DELAY = 60 * 1000;

let connectionId: string | undefined;

// 배포 환경의 서버는 모듈을 읽는 동안 난수를 만들지 못하므로 브라우저에서 처음 연결할 때 만든다.
const getConnectionId = () => {
  connectionId ??= crypto.randomUUID();
  return connectionId;
};

const isUnauthorized = (error: unknown) => {
  return error instanceof ApiError && error.httpStatus === 401;
};

const decideAfterRejection = async (queryClient: QueryClient): Promise<'open' | 'wait' | 'stop'> => {
  try {
    await queryClient.fetchQuery({ ...getGetMyUnreadNotificationCountApiQueryOptions(), staleTime: 0 });
    return 'open';
  } catch (error) {
    if (!isUnauthorized(error)) return 'wait';
  }

  // 여러 탭이 한꺼번에 토큰을 새로 받으면 늦은 탭은 한 번 실패한다. 다른 탭이 받은 쿠키로 다시 묻는다.
  try {
    await queryClient.fetchQuery({ ...getGetMeApiQueryOptions(), staleTime: 0 });
    return 'open';
  } catch (error) {
    return isUnauthorized(error) ? 'stop' : 'wait';
  }
};

const keepConnected = (queryClient: QueryClient, onLoggedOut: () => void) => {
  let isDisconnected = false;
  let retryDelay = MIN_RETRY_DELAY;
  let retryTimer: ReturnType<typeof setTimeout>;
  let closeStream: () => void;

  const open = () => {
    closeStream = openEventStream({
      connectionId: getConnectionId(),
      eventNames: EVENT_NAMES,
      onEvent: (eventName, data) => {
        if (eventName === 'connected') retryDelay = MIN_RETRY_DELAY;
        applyRealtimeEvent(queryClient, eventName, data);
      },
      onReject: scheduleRetry,
      onSilence: open,
    });
  };

  const retry = async () => {
    const decision = await decideAfterRejection(queryClient);
    if (isDisconnected) return;

    if (decision === 'open') open();
    if (decision === 'wait') scheduleRetry();
    if (decision === 'stop') onLoggedOut();
  };

  const scheduleRetry = () => {
    retryTimer = setTimeout(retry, retryDelay);
    retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY);
  };

  open();

  return () => {
    isDisconnected = true;
    clearTimeout(retryTimer);
    closeStream();
  };
};

export const useRealtimeConnection = () => {
  const queryClient = useQueryClient();
  const { data: me, dataUpdatedAt: meReceivedAt } = useGetMe();
  const [loggedOutMeReceivedAt, setLoggedOutMeReceivedAt] = useState<number>();
  const isTabActive = useIsTabActive();

  // 조회에 실패해도 전에 받은 내 정보가 남으므로, 멈춘 뒤에 새로 받아야 다시 로그인한 것으로 본다.
  const isLoggedOut = meReceivedAt === loggedOutMeReceivedAt;
  const connectingUserId = isTabActive && !isLoggedOut ? me?.id : undefined;

  // 가려서 닫은 탭은 멈춘 적이 있어도 다시 볼 때 연다.
  if (!isTabActive && isLoggedOut) setLoggedOutMeReceivedAt(undefined);

  useEffect(() => {
    if (!connectingUserId) return;

    return keepConnected(queryClient, () => {
      setLoggedOutMeReceivedAt(queryClient.getQueryState(getMeQueryKey())?.dataUpdatedAt);
    });
  }, [queryClient, connectingUserId]);
};
