'use client';

import { ArrowUp } from 'lucide-react';
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import type { MessageComposerSubmission, MessageReplyTarget } from '@/entities/message';
import { useEnsureLoggedIn, useGetMe } from '@/entities/user';
import { MESSAGE_MAX_LENGTH, useMessageDraft } from '@/features/message-composer/model/use-message-draft';
import { ComposerReplyBand } from '@/features/message-composer/ui/composer-reply-band';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from '@/shared/ui/input-group';
import { Kbd } from '@/shared/ui/kbd';
import { Spinner } from '@/shared/ui/spinner';

const REPLY_PLACEHOLDER = '답글 남기기';
// 한글 입력기가 처리하는 키는 229로 온다. isComposing을 채우지 않는 브라우저가 있어 함께 본다.
const IME_PROCESSING_KEY_CODE = 229;

type Props = {
  placeholder: string;
  replyTarget?: MessageReplyTarget;
  onCancelReply?: () => void;
  contextBand?: ReactNode;
  onSubmit: (submission: MessageComposerSubmission) => Promise<boolean>;
};

export function MessageComposer({ placeholder, replyTarget, onCancelReply, contextBand, onSubmit }: Props) {
  const replyToMessageId = replyTarget?.messageId;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isMultiline, setIsMultiline] = useState(false);
  const lengthId = useId();
  const { data: me } = useGetMe();
  const ensureLoggedIn = useEnsureLoggedIn();
  const { text, content, isSending, canSend, setText, sendMessage, handleCompositionStart, handleCompositionEnd } =
    useMessageDraft({ replyToMessageId, onSubmit });
  const isTooLong = content.length > MESSAGE_MAX_LENGTH;

  useEffect(() => {
    if (replyToMessageId) textareaRef.current?.focus();
  }, [replyToMessageId]);

  // 보내기와 되돌리기도 글을 바꾸므로 입력 이벤트가 아니라 글이 바뀔 때마다 잰다.
  useLayoutEffect(() => {
    if (textareaRef.current) setIsMultiline(hasMultipleLines(textareaRef.current));
  }, [text]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage();
    textareaRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!me) {
      if (isTypingKey(event)) ensureLoggedIn();
      return;
    }
    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;

    event.preventDefault();
    if (isComposingKey(event) || event.repeat) return;
    void sendMessage();
  };

  const handleCancelReply = () => {
    onCancelReply?.();
    textareaRef.current?.focus();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      {replyTarget ? <ComposerReplyBand replyTarget={replyTarget} onCancel={handleCancelReply} /> : contextBand}
      <InputGroup variant="composer" data-multiline={isMultiline}>
        <InputGroupTextarea
          ref={textareaRef}
          variant="composer"
          rows={1}
          aria-label="메시지"
          aria-describedby={isTooLong ? lengthId : undefined}
          value={text}
          placeholder={replyTarget ? REPLY_PLACEHOLDER : placeholder}
          readOnly={!me}
          onClick={ensureLoggedIn}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            type="submit"
            size="composer"
            variant={content ? 'default' : 'ghost'}
            disabled={!canSend}
            aria-label="보내기"
          >
            {isSending ? <Spinner aria-hidden /> : <ArrowUp aria-hidden />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <div className="text-meta text-muted-foreground flex justify-end px-4">
        <p className="mr-auto hidden items-center gap-1 md:flex">
          <Kbd>Enter</Kbd> 보내기 · <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> 줄바꿈
        </p>
        {isTooLong && (
          <p id={lengthId} className="text-destructive tabular-nums">
            {content.length.toLocaleString('ko-KR')}/{MESSAGE_MAX_LENGTH.toLocaleString('ko-KR')}
          </p>
        )}
      </div>
    </form>
  );
}

const isComposingKey = ({ nativeEvent, keyCode }: KeyboardEvent) =>
  nativeEvent.isComposing || keyCode === IME_PROCESSING_KEY_CODE;

const isTypingKey = (event: KeyboardEvent) => {
  const isShortcut = event.ctrlKey || event.altKey || event.metaKey;
  return !isShortcut && (event.key.length === 1 || isComposingKey(event));
};

const hasMultipleLines = (textarea: HTMLTextAreaElement) => {
  if (textarea.value.includes('\n')) return true;

  const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(textarea);
  const contentHeight = textarea.scrollHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
  return contentHeight > parseFloat(lineHeight) * 1.5;
};
