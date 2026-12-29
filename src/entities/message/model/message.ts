export type MessageReplyTarget = {
  messageId: string;
  authorName: string;
  content: string;
};

export type MessageComposerSubmission = {
  // 앞뒤 공백을 뗀 글자다.
  content: string;
  // 답글 모드에서 보냈을 때만 있다.
  replyToMessageId?: string;
};
