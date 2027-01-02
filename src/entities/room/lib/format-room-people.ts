type RoomPeople = { memberCount: number; onlineCount?: number };

const formatCount = (count: number) => count.toLocaleString('ko-KR');

export const formatRoomPeople = ({ memberCount, onlineCount = 0 }: RoomPeople) =>
  onlineCount > 0 ? `${formatCount(onlineCount)}명 대화 중` : `참여 ${formatCount(memberCount)}명`;

export const formatRoomResultPeople = (room: RoomPeople) => {
  const members = `멤버 ${formatCount(room.memberCount)}명`;
  return (room.onlineCount ?? 0) > 0 ? `${members} · ${formatRoomPeople(room)}` : members;
};
