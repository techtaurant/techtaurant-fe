'use client';

import { Send } from 'lucide-react';
import type { ReactNode } from 'react';

import { PostManageMenu, type PostManageMenuProps } from '@/features/post-detail-interactions/ui/post-manage-menu';
import { getPostPath } from '@/shared/config/navigation';
import { Button } from '@/shared/ui/button';
import { Separator } from '@/shared/ui/separator';
import { toast } from '@/shared/ui/toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

const SHARE_LABEL = '공유';
const LINK_COPIED_MESSAGE = '글 링크를 복사했어요';
const LINK_COPY_FAILED_MESSAGE = '링크를 복사하지 못했어요. 주소창에서 직접 복사해 주세요';

type Props = Pick<PostManageMenuProps, 'post' | 'onDeleted'> & {
  children: ReactNode;
};

export function PostDetailActionBar({ post, children, onDeleted }: Props) {
  return (
    <div>
      <Separator />
      <div role="group" aria-label="글 반응" className="flex items-center justify-between gap-1 py-2">
        <div className="flex items-center gap-1">{children}</div>
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={SHARE_LABEL} onClick={() => copyPostLink(post.id)} />
              }
            >
              <Send aria-hidden className="size-5" />
            </TooltipTrigger>
            <TooltipContent>{SHARE_LABEL}</TooltipContent>
          </Tooltip>
          <PostManageMenu post={post} onDeleted={onDeleted} />
        </div>
      </div>
      <Separator />
    </div>
  );
}

// 지금 주소에는 읽던 위치나 알림에서 온 표시가 붙어 있을 수 있어, 글 주소를 새로 만든다.
const copyPostLink = async (postId: string) => {
  const postUrl = new URL(getPostPath(postId), window.location.origin).href;

  try {
    await navigator.clipboard.writeText(postUrl);
    toast.success(LINK_COPIED_MESSAGE);
  } catch {
    toast.error(LINK_COPY_FAILED_MESSAGE);
  }
};
