import type { ReactNode } from 'react';

import { CategoryTree, CategoryTreeSheet } from '@/entities/category';
import type { CategoryResponse } from '@/shared/api/generated';
import { ScrollArea } from '@/shared/ui/scroll-area';
import { Skeleton } from '@/shared/ui/skeleton';

const RAIL_TITLE = '카테고리';
const LOADING_LABEL = '글을 불러오는 중';
const SKELETON_CATEGORY_COUNT = 3;
const SKELETON_POST_ROW_COUNT = 3;

type OwnerPostsLayoutProps = {
  // API가 준 그대로 받는다.
  categories: CategoryResponse[];
  totalPostCount: number;
  // 빈 문자열이면 전체를 고른 상태다.
  selectedCategoryPath: string;
  children: ReactNode;
};

// 조직과 프로필의 글 탭이 함께 쓰는 틀이다. 감싸는 화면의 바깥 어딘가에 @container가 있어야 한다.
// 옆 목록과 버튼을 둘 다 그려 두고 CSS로 하나만 보인다. 너비를 재어 고르면 서버가 그린 첫 화면과 달라진다.
export function OwnerPostsLayout({ children, ...categoryTreeProps }: OwnerPostsLayoutProps) {
  const hasVisibleCategory = categoryTreeProps.categories.some(({ postCount }) => postCount > 0);

  return (
    <OwnerPostsFrame
      categoryRail={
        hasVisibleCategory && (
          <ScrollArea className="flex min-h-0 flex-col">
            <CategoryTree {...categoryTreeProps} />
          </ScrollArea>
        )
      }
      categoryButton={hasVisibleCategory && <CategoryTreeSheet {...categoryTreeProps} />}
    >
      {children}
    </OwnerPostsFrame>
  );
}

// 카테고리와 글을 함께 기다릴 때 쓴다. 실제 화면과 같은 틀이라 자리가 어긋나지 않는다.
export function OwnerPostsSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL}>
      <OwnerPostsFrame
        categoryRail={
          <div className="flex flex-col gap-1">
            {Array.from({ length: SKELETON_CATEGORY_COUNT }, (_, index) => (
              <Skeleton key={index} className="h-9 w-full" />
            ))}
          </div>
        }
        categoryButton={<Skeleton className="h-12 w-32 md:h-10" />}
      >
        <PostRowSkeletons />
      </OwnerPostsFrame>
    </div>
  );
}

// 옆 목록이 이미 있거나 프로필에서 글만 기다릴 때 쓴다.
export function OwnerPostRowsSkeleton() {
  return (
    <div role="status" aria-label={LOADING_LABEL}>
      <PostRowSkeletons />
    </div>
  );
}

function PostRowSkeletons() {
  return Array.from({ length: SKELETON_POST_ROW_COUNT }, (_, index) => (
    <div key={index} data-testid="post-row-skeleton" className="border-border flex gap-3 border-b p-4">
      <Skeleton className="w-28 shrink-0 md:w-44" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-40 max-w-full" />
        <Skeleton className="h-7 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    </div>
  ));
}

type OwnerPostsFrameProps = {
  categoryRail: ReactNode;
  categoryButton: ReactNode;
  children: ReactNode;
};

// 옆 목록은 192px이고, 너비와 간격(208px)만큼 왼쪽으로 빼서 글 열의 위치와 너비를 바꾸지 않는다.
function OwnerPostsFrame({ categoryRail, categoryButton, children }: OwnerPostsFrameProps) {
  return (
    <div className="flex">
      {categoryRail && (
        <div data-testid="category-rail" className="@category-rail:block mr-4 -ml-52 hidden w-48 shrink-0">
          <div className="sticky top-0 flex max-h-svh flex-col gap-2 py-4">
            <p className="px-3 text-sm font-bold">{RAIL_TITLE}</p>
            {categoryRail}
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {categoryButton && (
          <div data-testid="category-button" className="@category-rail:hidden px-4 pt-3">
            {categoryButton}
          </div>
        )}
        <div>{children}</div>
      </div>
    </div>
  );
}
