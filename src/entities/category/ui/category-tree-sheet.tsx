'use client';

import { ListTree, X } from 'lucide-react';
import { useId, useState } from 'react';

import { splitCategoryPath } from '@/entities/category/lib/category-path';
import { findCategoryByPath } from '@/entities/category/lib/find-category-by-path';
import type { CategoryTreeProps } from '@/entities/category/ui/category-tree';
import { CategoryTree } from '@/entities/category/ui/category-tree';
import { Button } from '@/shared/ui/button';
import { ScrollArea } from '@/shared/ui/scroll-area';
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';

type Props = Omit<CategoryTreeProps, 'onCategorySelect'>;

// 닫힌 동안에도 무엇을 골랐는지 알 수 있도록 고른 경로를 버튼 옆에 보인다.
export function CategoryTreeSheet({ categories, totalPostCount, selectedCategoryPath }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedPathId = useId();

  // 아래 단계가 있으면 이어서 고를 수 있도록 열어 둔다. 전체는 어느 카테고리도 아니어서 늘 닫는다.
  const closeAfterLastStep = (categoryPath: string) => {
    const selectedCategory = findCategoryByPath(categories, categoryPath);
    const canGoDeeper = categories.some(
      ({ parentId, postCount }) => postCount > 0 && parentId && parentId === selectedCategory?.id,
    );
    if (!canGoDeeper) setIsOpen(false);
  };

  return (
    <div className="flex items-center gap-3">
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetTrigger
          render={<Button variant="outline" aria-describedby={selectedCategoryPath ? selectedPathId : undefined} />}
        >
          <ListTree aria-hidden />
          카테고리 보기
        </SheetTrigger>
        <SheetContent side="left" showCloseButton={false}>
          <SheetHeader>
            <div className="flex items-center justify-between gap-2">
              <SheetTitle>카테고리</SheetTitle>
              <SheetClose render={<Button variant="ghost" size="icon-touch" aria-label="닫기" />}>
                <X aria-hidden />
              </SheetClose>
            </div>
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1">
            <div className="px-1 pb-6">
              <CategoryTree
                categories={categories}
                totalPostCount={totalPostCount}
                selectedCategoryPath={selectedCategoryPath}
                onCategorySelect={closeAfterLastStep}
              />
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>
      {selectedCategoryPath && (
        <p id={selectedPathId} className="min-w-0 text-sm wrap-anywhere break-keep">
          <span className="sr-only">고른 카테고리: </span>
          {splitCategoryPath(selectedCategoryPath).join(' / ')}
        </p>
      )}
    </div>
  );
}
