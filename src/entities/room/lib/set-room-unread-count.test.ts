import { QueryClient } from '@tanstack/react-query';

import { getMyRoomsQueryKey } from '@/entities/room/api/use-get-my-rooms';
import { setRoomUnreadCount } from '@/entities/room/lib/set-room-unread-count';
import { createJoinedRoom } from '@/entities/room/testing/create-joined-room';
import type { ApiResponseListJoinedRoomResponse } from '@/shared/api/generated';

it('참여한 방 캐시에서 지정한 방의 안 읽은 수만 서버가 보낸 값으로 바꾼다', () => {
  // 준비
  const client = new QueryClient();
  const otherRoom = createJoinedRoom({ id: 'go', name: 'Go', unreadCount: 3 });
  const room = createJoinedRoom({ unreadCount: 12 });
  const response: ApiResponseListJoinedRoomResponse = { status: 200, message: 'OK', data: [otherRoom, room] };
  client.setQueryData(getMyRoomsQueryKey(), response);
  const expected = { ...response, data: [{ ...otherRoom }, { ...room, unreadCount: 5 }] };

  // 실행
  setRoomUnreadCount(client, room.id, 5);

  // 확인
  expect(client.getQueryData(getMyRoomsQueryKey())).toEqual(expected);
});
