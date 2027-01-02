import Link from 'next/link';
import { Fragment } from 'react';

import { UserAvatar } from '@/entities/user';
import { type PostDetailResponse, PostDetailResponseStatus } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';
import { formatPublishedTime } from '@/shared/lib/format-date';
import { Badge } from '@/shared/ui/badge';

const PROFILE_LINK_CLASS = 'text-foreground font-bold hover:underline';

export function PostDetailByline({ post }: { post: PostDetailResponse }) {
  const { author, coauthors, createdAt, readingMinutes, status } = post;

  return (
    <div data-testid="post-byline" className="flex items-center gap-3">
      <span aria-hidden className="shrink-0">
        <UserAvatar userId={author.id} name={author.name} profileImageUrl={author.profileImageUrl} className="size-8" />
      </span>
      <div className="text-meta text-muted-foreground flex min-w-0 flex-col wrap-anywhere">
        <p className="text-sm">
          <Link href={getProfilePath(author.id)} className={PROFILE_LINK_CLASS}>
            {author.name}
          </Link>
        </p>
        {coauthors.length > 0 && (
          <p>
            함께 쓴 사람{' '}
            {coauthors.map(({ id, name }, index) => (
              <Fragment key={id}>
                {index > 0 && ', '}
                <Link href={getProfilePath(id)} className={PROFILE_LINK_CLASS}>
                  {name}
                </Link>
              </Fragment>
            ))}
          </p>
        )}
        <p>
          <time dateTime={createdAt} suppressHydrationWarning>
            {formatPublishedTime(createdAt)}
          </time>{' '}
          · {readingMinutes}분 읽기{' '}
          {status === PostDetailResponseStatus.PRIVATE && <Badge variant="secondary">비공개</Badge>}
        </p>
      </div>
    </div>
  );
}
