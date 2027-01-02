import type { RoomResponse } from '@/shared/api/generated';

// BE는 비어 있는 설명을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type RoomExample = Omit<RoomResponse, 'description'> & { description: string | null };

const ROOM: RoomExample = {
  id: '01a2c4f0-5b1e-7c3a-8d20-6f1e9a4b7c01',
  name: 'Kotlin',
  memberCount: 1,
  onlineCount: 0,
  description: null,
};

export const createRoom = (overrides: Partial<RoomExample> = {}) => {
  return { ...ROOM, ...overrides } as RoomResponse;
};
