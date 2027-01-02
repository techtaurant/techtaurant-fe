import { FileText, Link2, type LucideIcon, Quote } from 'lucide-react';

import type { MessagePostSummaryResponse, MessageResponse } from '@/shared/api/generated';

type Props = {
  kind: MessageResponse['kind'];
  post?: MessagePostSummaryResponse;
};

// 보통 메시지와 답글에는 라벨이 없다.
export function MessageKindLabel({ kind, post }: Props) {
  switch (kind) {
    case 'POST':
      return <KindLabel icon={FileText} text={describePublishedPost(post)} />;
    case 'LINK':
      return <KindLabel icon={Link2} text="링크를 공유했어요" />;
    case 'LINE':
      return <KindLabel icon={Quote} text="글의 한 줄에 댓글을 남겼어요" />;
    default:
      return null;
  }
}

function KindLabel({ icon: KindIcon, text }: { icon: LucideIcon; text: string }) {
  return (
    <p className="text-meta text-muted-foreground flex items-center gap-1">
      <KindIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0">{text}</span>
    </p>
  );
}

const describePublishedPost = (post?: MessagePostSummaryResponse) => {
  const publishing = post?.organization ? `${post.organization.name}에 블로그 글을 올렸어요` : '블로그 글을 올렸어요';
  const coauthorNames = (post?.coauthors ?? []).map(({ name }) => name);
  if (coauthorNames.length === 0) return publishing;

  return `${publishing} · ${coauthorNames.join(', ')} 님과 함께 썼어요`;
};
