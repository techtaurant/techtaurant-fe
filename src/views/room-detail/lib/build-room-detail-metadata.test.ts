import { createRoom } from '@/entities/room/testing/create-room';
import { buildRoomDetailMetadata } from '@/views/room-detail/lib/build-room-detail-metadata';

const ROOM = createRoom({ name: 'PostgreSQL', description: '운영과 튜닝 이야기를 나눠요.' });
const ROOM_PATH = `/rooms/${ROOM.id}`;

describe('방 화면의 검색 정보', () => {
  it('방 이름이 제목, 소개가 설명, 값 없는 방 주소가 대표 주소이고 검색에서 빼지 않는다', () => {
    const metadata = buildRoomDetailMetadata(ROOM, {});

    expect(metadata).toMatchObject({
      title: '#PostgreSQL',
      description: '운영과 튜닝 이야기를 나눠요.',
      alternates: { canonical: ROOM_PATH },
    });
    expect(metadata).not.toHaveProperty('robots');
  });

  it('소개가 없으면 이름을 넣은 기본 문장이 설명이다', () => {
    const metadata = buildRoomDetailMetadata(createRoom({ name: 'Kotlin', description: null }), {});

    expect(metadata.description).toBe('아직 소개가 없어요. #Kotlin 이야기를 나누는 방이에요.');
  });

  it('종류로 거른 주소는 검색에서 빼되 링크는 따라가게 한다', () => {
    const metadata = buildRoomDetailMetadata(ROOM, { filter: 'post' });

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it('보는 자리만 바꾼 주소는 빼지 않고, 대표 주소에 그 값을 넣지 않는다', () => {
    const metadata = buildRoomDetailMetadata(ROOM, { focus: '01a2c4f0-5b1e-7c3a-8d20-6f1e9a4b7c99' });

    expect(metadata).not.toHaveProperty('robots');
    expect(metadata.alternates).toEqual({ canonical: ROOM_PATH });
  });

  it('없는 방은 제목이 "방"이고 검색에서 빼며 링크도 따라가지 않게 한다', () => {
    const metadata = buildRoomDetailMetadata(undefined, {});

    expect(metadata).toEqual({ title: '방', robots: { index: false, follow: false } });
  });
});
