import { useRef, useState } from 'react';

import type { MessageComposerSubmission } from '@/entities/message';
import { ApiError } from '@/shared/api/api-error';
import { toast } from '@/shared/ui/toast';

export const MESSAGE_MAX_LENGTH = 2000;

const MENTION_NOT_ALLOWED_STATUS_CODE = 11008;
const MENTION_NOT_ALLOWED_MESSAGE = '언급할 수 없는 사용자가 있어요. 해당 멘션을 지우고 다시 보내 주세요.';
const SEND_FAILED_MESSAGE = '메시지를 보내지 못했어요. 잠시 후 다시 시도해 주세요.';

type Params = {
  replyToMessageId?: string;
  onSubmit: (submission: MessageComposerSubmission) => Promise<boolean>;
};

export const useMessageDraft = ({ replyToMessageId, onSubmit }: Params) => {
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  // 화면이 다시 그려지기 전에 온 Enter는 isSending이 아직 거짓이라 ref로 막는다.
  const isSendingRef = useRef(false);
  const isComposingRef = useRef(false);
  const unsentTextRef = useRef('');

  const content = text.trim();
  const canSend = content !== '' && content.length <= MESSAGE_MAX_LENGTH && !isSending;

  const restoreUnsentText = () => {
    // 조합 중인 글칸의 값을 바꾸면 조합하던 한글이 깨지므로 조합이 끝난 뒤에 되돌린다.
    if (isComposingRef.current || !unsentTextRef.current) return;

    const unsentText = unsentTextRef.current;
    unsentTextRef.current = '';
    setText((newText) => (newText ? `${unsentText}\n${newText}` : unsentText));
  };

  const sendMessage = async () => {
    if (!canSend || isSendingRef.current) return;
    isSendingRef.current = true;

    // 응답을 받은 뒤에 비우면 그사이 새로 쓴 글까지 지워진다.
    setText('');
    setIsSending(true);

    let isSaved = false;
    try {
      isSaved = await onSubmit({ content, ...(replyToMessageId && { replyToMessageId }) });
    } catch (error) {
      toast.error(isMentionRefused(error) ? MENTION_NOT_ALLOWED_MESSAGE : SEND_FAILED_MESSAGE);
    }

    if (!isSaved) {
      unsentTextRef.current = text;
      restoreUnsentText();
    }
    isSendingRef.current = false;
    setIsSending(false);
  };

  const handleCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleCompositionEnd = () => {
    isComposingRef.current = false;
    restoreUnsentText();
  };

  return { text, content, isSending, canSend, setText, sendMessage, handleCompositionStart, handleCompositionEnd };
};

const isMentionRefused = (error: unknown) =>
  error instanceof ApiError && error.customStatusCode === MENTION_NOT_ALLOWED_STATUS_CODE;
