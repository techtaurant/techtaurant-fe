import { getMessagePath } from '@/entities/message/lib/get-message-path';
import { createMessage } from '@/entities/message/testing/create-message';

const ROOMS = [
  { id: 'room-1', name: 'PostgreSQL' },
  { id: 'room-2', name: '백엔드' },
];
const POST = { id: 'post-1', title: '체크포인트 튜닝', contentPreview: '', coauthors: [], readingMinutes: 5 };
const ROOT_IN_ROOMS = createMessage({ id: 'root', rooms: ROOMS });
const POST_WITHOUT_ROOM = createMessage({ id: 'root', kind: 'POST', rooms: [], post: POST });
const LINE_WITHOUT_ROOM = createMessage({ id: 'root', kind: 'LINE', rooms: [], post: POST });
const REPLY_IN_ROOMS = createMessage({ id: 'reply', kind: 'REPLY', rooms: ROOMS });
const REPLY_WITHOUT_ROOM = createMessage({ id: 'reply', kind: 'REPLY', rooms: [] });

describe('메시지가 보이는 화면의 주소', () => {
  it.each([
    ['방이 있는 메시지', ROOT_IN_ROOMS, undefined, '/rooms/room-1?focus=root'],
    [
      '방이 있는 대표 메시지',
      createMessage({ ...POST_WITHOUT_ROOM, rooms: ROOMS }),
      undefined,
      '/rooms/room-1?focus=root',
    ],
    ['방이 있는 메시지의 답글', REPLY_IN_ROOMS, ROOT_IN_ROOMS, '/rooms/room-1?focus=reply'],
    ['방이 있고 맨 위 메시지를 모르는 답글', REPLY_IN_ROOMS, undefined, '/rooms/room-1?focus=reply'],
    ['방이 없는 대표 메시지', POST_WITHOUT_ROOM, undefined, '/posts/post-1'],
    ['방이 없는 줄 댓글', LINE_WITHOUT_ROOM, undefined, '/posts/post-1'],
    ['방이 없는 대표 메시지의 답글', REPLY_WITHOUT_ROOM, POST_WITHOUT_ROOM, '/posts/post-1'],
    ['방이 없는 줄 댓글의 답글', REPLY_WITHOUT_ROOM, LINE_WITHOUT_ROOM, '/posts/post-1'],
    ['방도 글도 알 수 없는 답글', REPLY_WITHOUT_ROOM, undefined, '/'],
  ])('%s', (_, message, rootMessage, path) => {
    expect(getMessagePath(message, rootMessage)).toBe(path);
  });
});
