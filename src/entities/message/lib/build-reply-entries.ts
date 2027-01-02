import type { MessageResponse } from '@/shared/api/generated';

export type ReplyEntry = {
  reply: MessageResponse;
  nestedReplies: MessageResponse[];
};

export function buildReplyEntries(replies: MessageResponse[], parentId: string, depth: 1 | 2) {
  const entries: ReplyEntry[] = [];

  // 서버가 부모 바로 뒤에 자손을 모두 보낸다. 2단부터는 더 나누지 않는다.
  for (const reply of replies) {
    if (depth === 2 || reply.parentMessageId === parentId) {
      entries.push({ reply, nestedReplies: [] });
    } else {
      entries.at(-1)?.nestedReplies.push(reply);
    }
  }
  return entries;
}
