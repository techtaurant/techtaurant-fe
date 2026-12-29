export type MessageReplyTarget = {
  messageId: string;
  authorName: string;
  content: string;
};

export type MessageComposerSubmission = {
  // 앞뒤 공백을 뗀 글자다.
  content: string;
};
