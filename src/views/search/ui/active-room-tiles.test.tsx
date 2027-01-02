import { render, screen, within } from '@testing-library/react';

import { createRoom } from '@/entities/room/testing/create-room';
import { ActiveRoomTiles } from '@/views/search/ui/active-room-tiles';

it('한 방에서만 대화 중이면 그 방에만 대화 인원을 표시한다', () => {
  const rooms = ['MCP', '개발', '성능', '테스트'].map((name, index) =>
    createRoom({ id: name, name, onlineCount: index === 0 ? 37 : 0, memberCount: 1284 }),
  );
  render(<ActiveRoomTiles rooms={rooms} />);

  const group = within(screen.getByRole('region', { name: '지금 활발한 방' }));
  expect(group.getByRole('link', { name: /#MCP/ })).toHaveTextContent('37명 대화 중');
  expect(group.getAllByText('참여 1,284명')).toHaveLength(3);
  expect(group.queryByText('0명 대화 중')).not.toBeInTheDocument();
});
