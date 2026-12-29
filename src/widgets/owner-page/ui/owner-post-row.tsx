import Link from 'next/link';

import { CategoryBreadcrumb } from '@/entities/category';
import { PostOwnerThumbnail } from '@/entities/post-list';
import type { PostListItemResponse } from '@/shared/api/generated';
import { PostListItemResponseStatus } from '@/shared/api/generated';
import { getOrganizationPath, getPostPath, getProfilePath } from '@/shared/config/navigation';
import { formatDisplayTime } from '@/shared/lib/format-date';
import { Badge } from '@/shared/ui/badge';

const PRIVATE_BADGE_LABEL = '비공개';

type Props = {
  post: PostListItemResponse;
  // 조직 글은 글마다 글쓴이가 달라 이름을 함께 보인다. 프로필은 화면 주인이 글쓴이라 보이지 않는다.
  isAuthorShown?: boolean;
};

const getPostOwner = ({ organization, authorId, authorName }: PostListItemResponse) => {
  if (organization) {
    const { id, name } = organization;
    return { id, name, label: name, href: getOrganizationPath(id) };
  }

  return { id: authorId, name: authorName, label: `${authorName} 블로그`, href: getProfilePath(authorId) };
};

export function OwnerPostRow({ post, isAuthorShown = false }: Props) {
  const { label, href, ...owner } = getPostOwner(post);
  const isPrivate = post.status === PostListItemResponseStatus.PRIVATE;

  return (
    <article className="border-border hover:bg-muted/50 relative flex items-start gap-3 border-b p-4 transition-colors duration-150 ease-out">
      <PostOwnerThumbnail owner={owner} imageUrl={post.hasThumbnail ? post.thumbnailUrl : null} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {/* 제목 링크가 줄 전체를 덮으므로 경로만 그 위에 둔다. 경로 옆의 빈 자리를 눌러도 글이 열리게 너비를 경로에 맞춘다. */}
        <div className="relative z-10 self-start">
          <CategoryBreadcrumb owner={{ label, href }} categoryPath={post.category?.path ?? ''} />
        </div>
        <h2 className="text-lg font-bold">
          <Link
            href={getPostPath(post.id)}
            aria-label={`블로그 글 ${post.title}`}
            className="focus-visible:after:ring-ring line-clamp-2 wrap-anywhere after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset"
          >
            {post.title}
          </Link>
        </h2>
        {post.subtitle && <p className="text-muted-foreground truncate text-sm">{post.subtitle}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-meta text-muted-foreground">
            {isAuthorShown && `${post.authorName} · `}
            <time dateTime={post.createdAt} suppressHydrationWarning>
              {formatDisplayTime(post.createdAt)}
            </time>
            {` · ${post.readingMinutes}분 읽기`}
          </p>
          {isPrivate && <Badge variant="secondary">{PRIVATE_BADGE_LABEL}</Badge>}
        </div>
      </div>
    </article>
  );
}
