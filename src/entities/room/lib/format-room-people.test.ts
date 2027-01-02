import { formatRoomPeople, formatRoomResultPeople } from '@/entities/room/lib/format-room-people';

it('대화 중인 사람이 있을 때만 그 수를 보이고, 없으면 참여 인원을 보인다', () => {
  expect(formatRoomPeople({ memberCount: 1284, onlineCount: 37 })).toBe('37명 대화 중');
  expect(formatRoomPeople({ memberCount: 1284, onlineCount: 0 })).toBe('참여 1,284명');
  expect(formatRoomPeople({ memberCount: 1284 })).toBe('참여 1,284명');
});

it('방 검색 결과는 멤버 수를 보이고 대화 중인 사람이 있을 때만 덧붙인다', () => {
  expect(formatRoomResultPeople({ memberCount: 1284, onlineCount: 37 })).toBe('멤버 1,284명 · 37명 대화 중');
  expect(formatRoomResultPeople({ memberCount: 1284, onlineCount: 0 })).toBe('멤버 1,284명');
  expect(formatRoomResultPeople({ memberCount: 1284 })).toBe('멤버 1,284명');
});
