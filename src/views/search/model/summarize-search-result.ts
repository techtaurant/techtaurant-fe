import { FileText, type LucideIcon } from 'lucide-react';

import type { SearchExcerptResponse, SearchPostResponse } from '@/shared/api/generated';
import { getPostPath } from '@/shared/config/navigation';

export type SearchResultSummary = {
  id: string;
  href: string;
  title: string;
  excerpt: SearchExcerptResponse | null;
  metaText: string;
  mark: { icon: LucideIcon };
};

export const summarizePostResult = (post: SearchPostResponse): SearchResultSummary => {
  const ownerLabel = post.organizationName ?? `${post.authorName} 블로그`;

  return {
    id: post.id,
    href: getPostPath(post.id),
    title: post.title,
    excerpt: post.excerpt ?? null,
    metaText: `${ownerLabel} · ${post.readingMinutes}분 읽기`,
    mark: { icon: FileText },
  };
};
