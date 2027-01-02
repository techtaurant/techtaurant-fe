import type { RoomResponse } from '@/shared/api/generated';

export const getRoomDescription = ({ name, description }: RoomResponse) => {
  return description || `아직 소개가 없어요. #${name} 이야기를 나누는 방이에요.`;
};
