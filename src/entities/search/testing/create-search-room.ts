import type { SearchRoomResponse } from '@/shared/api/generated';

export const createSearchRoom = (overrides: Partial<SearchRoomResponse> = {}): SearchRoomResponse => ({
  id: 'database',
  name: '데이터베이스',
  memberCount: 1284,
  onlineCount: 0,
  ...overrides,
});
