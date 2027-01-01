import { FolderSearch } from 'lucide-react';
import Link from 'next/link';

import type { CategoryOwner } from '@/entities/category';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';

const TITLE = '고른 카테고리에 맞는 글이 없어요';
const DESCRIPTION = '카테고리 이름이 바뀌었거나 글이 옮겨졌을 수 있어요.';
const ALL_POSTS_LINK_LABEL = '전체 글 보기';

type Props = {
  owner: CategoryOwner;
};

export function CategoryWithoutPosts({ owner }: Props) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <FolderSearch aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{TITLE}</EmptyTitle>
        <EmptyDescription>{DESCRIPTION}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {/* cn으로 합치지 않으면 기본 투명 테두리가 outline의 테두리를 가린다. */}
        <Link href={owner.href} scroll={false} className={cn(buttonVariants({ variant: 'outline' }))}>
          {ALL_POSTS_LINK_LABEL}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
