import { render, screen } from '@testing-library/react';

import { createRoom } from '@/entities/room/testing/create-room';
import type { RoomResponse } from '@/shared/api/generated';
import { RoomHeader } from '@/views/room-detail/ui/room-header';

// 참여와 알림 끄기 버튼은 그 기능의 테스트가 확인한다.
jest.mock('@/features/room-membership/ui/room-membership-actions', () => ({ RoomMembershipActions: () => null }));

const renderHeader = (room: RoomResponse) => render(<RoomHeader room={room} />);

describe('방 머리', () => {
  it('#이름 제목, 소개, 천 단위로 끊은 참여자 수를 보이고, 이름 앞에 방 목록으로 가는 링크를 둔다', () => {
    renderHeader(createRoom({ name: 'PostgreSQL', description: '운영과 튜닝 이야기를 나눠요.', memberCount: 1284 }));

    const title = screen.getByRole('heading', { level: 1, name: '#PostgreSQL' });
    expect(screen.getByText('운영과 튜닝 이야기를 나눠요.')).toBeInTheDocument();
    expect(screen.getByText('참여 1,284명')).toBeInTheDocument();
    const roomListLink = screen.getByRole('link', { name: '방 목록으로' });
    expect(roomListLink).toHaveAttribute('href', '/rooms');
    expect(roomListLink.compareDocumentPosition(title)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('소개가 없는 방은 이름을 넣은 기본 문장을 보인다', () => {
    renderHeader(createRoom({ name: 'Kotlin', description: null }));

    expect(screen.getByText('아직 소개가 없어요. #Kotlin 이야기를 나누는 방이에요.')).toBeInTheDocument();
  });
});
