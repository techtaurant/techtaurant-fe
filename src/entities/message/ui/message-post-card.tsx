'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

import type { MessagePostSummaryResponse, UserSummaryResponse } from '@/shared/api/generated';
import { getPostPath } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Attachment, AttachmentContent, AttachmentMedia, AttachmentTrigger } from '@/shared/ui/attachment';

type Props = {
  post: MessagePostSummaryResponse;
  author: UserSummaryResponse;
};

export function MessagePostCard({ post, author }: Props) {
  const { id, title, subtitle, thumbnailUrl, organization } = post;
  // 이미지 주소는 만료되고 메시지를 다시 읽으면 새로 온다. 받지 못한 주소를 기억해 새 주소는 다시 그린다.
  const [failedThumbnailUrl, setFailedThumbnailUrl] = useState<string>();
  const owner = organization ?? author;

  return (
    <Attachment className="w-full">
      <AttachmentMedia aria-hidden className="w-16">
        {thumbnailUrl && thumbnailUrl !== failedThumbnailUrl ? (
          <Image
            src={thumbnailUrl}
            alt=""
            fill
            sizes="64px"
            className="object-cover"
            onError={() => setFailedThumbnailUrl(thumbnailUrl)}
          />
        ) : (
          <span
            className={cn(
              'text-foreground flex size-full items-center justify-center text-xs font-bold',
              getHueBackgroundClass(getHueNumber(owner.id)),
            )}
          >
            {getNameInitial(owner.name)}
          </span>
        )}
      </AttachmentMedia>
      <AttachmentContent>
        <span className="text-meta text-muted-foreground block truncate">{owner.name}</span>
        <span className="line-clamp-2 text-base font-bold">{title}</span>
        {subtitle && <span className="text-muted-foreground mt-0.5 block truncate text-sm">{subtitle}</span>}
      </AttachmentContent>
      <AttachmentTrigger render={<Link href={getPostPath(id)} />} aria-label={`블로그 글 ${title}`} />
    </Attachment>
  );
}
