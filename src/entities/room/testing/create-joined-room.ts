import { createRoom } from '@/entities/room/testing/create-room';
import type { JoinedRoomResponse } from '@/shared/api/generated';

export const createJoinedRoom = (overrides: Partial<JoinedRoomResponse> = {}): JoinedRoomResponse => {
  const { id, name } = createRoom();
  return { id, name, isMuted: false, unreadCount: 0, ...overrides };
};
