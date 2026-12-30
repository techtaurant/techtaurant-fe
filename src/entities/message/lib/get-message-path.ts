import type { MessageResponse } from '@/shared/api/generated';
import { getPostPath, getRoomFocusPath, HOME_PATH } from '@/shared/config/navigation';

// 메시지가 보이는 화면의 주소다. 답글의 응답에는 글이 없으므로, 답글이면 그 대화의 맨 위 메시지를 함께 넘긴다.
export const getMessagePath = (message: MessageResponse, rootMessage?: MessageResponse) => {
  const [firstRoom] = message.rooms;
  if (firstRoom) return getRoomFocusPath(firstRoom.id, message.id);

  // 방이 없는 메시지는 태그 없이 발행한 글의 대표 메시지, 그 글의 줄 댓글과 답글뿐이다. 줄 댓글의 응답에는 아직 줄이 없어 글로 간다.
  const post = message.post ?? rootMessage?.post;
  return post ? getPostPath(post.id) : HOME_PATH;
};
