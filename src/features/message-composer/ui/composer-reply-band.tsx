import { Reply, X } from 'lucide-react';

import type { MessageReplyTarget } from '@/entities/message';
import { Button } from '@/shared/ui/button';

type Props = {
  replyTarget: MessageReplyTarget;
  onCancel: () => void;
};

export function ComposerReplyBand({ replyTarget, onCancel }: Props) {
  // 버튼이 띠보다 커도 띠가 높아지지 않게 높이를 고정하고, 버튼은 위아래로 넘치게 둔다.
  return (
    <div className="text-meta text-muted-foreground flex h-7 items-center gap-2 pl-4 md:h-6">
      <Reply aria-hidden className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 truncate">
        <b className="text-foreground font-bold">{replyTarget.authorName}</b>님에게 답글 · {replyTarget.content}
      </p>
      <Button variant="ghost" size="icon-touch" aria-label="답글 취소" onClick={onCancel}>
        <X aria-hidden />
      </Button>
    </div>
  );
}
