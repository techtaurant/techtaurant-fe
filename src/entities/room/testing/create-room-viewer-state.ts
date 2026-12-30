import type { RoomViewerStateResponse } from '@/shared/api/generated';

// 방 ID는 create-room의 예시 방과 같다.
export const createRoomViewerState = (overrides: Partial<RoomViewerStateResponse> = {}): RoomViewerStateResponse => {
  return { roomId: '01a2c4f0-5b1e-7c3a-8d20-6f1e9a4b7c01', isJoined: true, isMuted: false, ...overrides };
};
