'use client';

import { ListTree } from 'lucide-react';

import type { PostHeading } from '@/shared/lib/markdown/render-post-markdown';
import { Button } from '@/shared/ui/legacy-button';
import { useOpenPostDetailTocModal } from '@/views/post-detail/lib/use-open-post-detail-toc-modal';
import { PostDetailTocList } from '@/views/post-detail/ui/post-detail-toc-list';

type Props = {
  headings: PostHeading[];
};

export function PostDetailToc({ headings }: Props) {
  const openTocModal = useOpenPostDetailTocModal({ headings });

  if (headings.length === 0) return null;

  return (
    <>
      <aside className="absolute inset-y-0 left-full hidden w-[min(20rem,calc((100vw-67rem)/2))] pl-6 2xl:block">
        <div className="border-border top-below-app-header sticky border-l pl-6">
          <PostDetailTocList headings={headings} />
        </div>
      </aside>
      <Button
        variant="outline"
        onClick={openTocModal}
        className="bg-background/95 top-below-app-header fixed right-4 z-40 size-11 rounded-full p-0 shadow-lg backdrop-blur md:right-6 2xl:hidden"
      >
        <ListTree className="size-5" />
      </Button>
    </>
  );
}
