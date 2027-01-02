import { FileQuestionMark, FileX, type LucideIcon } from 'lucide-react';
import Link from 'next/link';

import { HOME_PATH } from '@/shared/config/navigation';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { PageColumn } from '@/shared/ui/page-column';

const HOME_LINK_LABEL = '홈으로 가기';

// 남의 비공개 글도 이 안내를 본다. 비공개 글이 있다는 사실이 드러나지 않게 까닭을 나눠 적지 않는다.
export function PostNotFound() {
  return (
    <PostUnavailable
      icon={FileQuestionMark}
      title="글을 찾을 수 없어요"
      description="주소가 잘못됐거나 볼 수 없는 글이에요."
    />
  );
}

export function PostDeleted() {
  return (
    <PostUnavailable
      icon={FileX}
      title="삭제된 글이에요"
      description="작성자나 조직 관리자가 삭제해 더는 읽을 수 없어요."
    />
  );
}

type Props = {
  icon: LucideIcon;
  title: string;
  description: string;
};

function PostUnavailable({ icon: UnavailableIcon, title, description }: Props) {
  return (
    <PageColumn className="flex-1">
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <UnavailableIcon aria-hidden className="text-muted-foreground size-12" />
          </EmptyMedia>
          <EmptyTitle>
            <h1>{title}</h1>
          </EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href={HOME_PATH} className={buttonVariants({ variant: 'default' })}>
            {HOME_LINK_LABEL}
          </Link>
        </EmptyContent>
      </Empty>
    </PageColumn>
  );
}
