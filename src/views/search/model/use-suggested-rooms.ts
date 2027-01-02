import { useGetRooms } from '@/entities/room';

export const SUGGESTED_ROOM_COUNT = 4;

export const useSuggestedRooms = (enabled = true) => {
  const { data, isPending } = useGetRooms({ enabled, params: { size: SUGGESTED_ROOM_COUNT } });
  // 같은 목록을 더 읽은 적이 있어도 제안에는 첫 네 방만 쓴다.
  const rooms = enabled ? (data?.slice(0, SUGGESTED_ROOM_COUNT) ?? []) : [];
  return { rooms, isPending };
};

export const getSuggestedRoomsTitle = (rooms: { onlineCount?: number }[]) =>
  rooms.some(({ onlineCount = 0 }) => onlineCount > 0) ? '지금 활발한 방' : '참여자가 많은 방';
