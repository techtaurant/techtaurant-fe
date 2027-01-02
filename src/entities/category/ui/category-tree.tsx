'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';

import { getCategoryHref } from '@/entities/category/lib/category-href';
import { findCategoryByPath } from '@/entities/category/lib/find-category-by-path';
import type { CategoryTreeNode } from '@/entities/category/lib/to-category-tree';
import { toVisibleCategoryTree } from '@/entities/category/lib/to-visible-category-tree';
import type { CategoryResponse } from '@/shared/api/generated';
import { cn } from '@/shared/lib/cn';
import { Badge } from '@/shared/ui/badge';

const TREE_LABEL = '카테고리';
const ALL_CATEGORIES_LABEL = '전체';
const ALL_CATEGORIES_PATH = '';
const SCROLL_BOX_SELECTOR = '[data-slot="scroll-area-viewport"]';

export type CategoryTreeProps = {
  // API가 준 그대로 받는다. 글이 없는 것을 빼고 늘어놓는 일은 여기서 한다.
  categories: CategoryResponse[];
  totalPostCount: number;
  // 빈 문자열이면 전체를 고른 상태다.
  selectedCategoryPath: string;
  onCategorySelect?: (categoryPath: string) => void;
};

// 전체와 맨 위 카테고리는 늘 보이고, 고른 경로만 한 단계씩 펼친다.
export function CategoryTree({
  categories,
  totalPostCount,
  selectedCategoryPath,
  onCategorySelect,
}: CategoryTreeProps) {
  const treeRef = useRef<HTMLElement>(null);
  const selection = getSelection(categories, selectedCategoryPath);

  useLayoutEffect(() => {
    if (treeRef.current) scrollToSelectedLink(treeRef.current);
  }, []);

  return (
    <nav ref={treeRef} aria-label={TREE_LABEL}>
      <ul className="flex flex-col gap-1">
        <li>
          <CategoryTreeLink
            categoryPath={ALL_CATEGORIES_PATH}
            label={ALL_CATEGORIES_LABEL}
            postCount={totalPostCount}
            selection={selection}
            onCategorySelect={onCategorySelect}
          />
        </li>
        <CategoryItems
          nodes={toVisibleCategoryTree(categories)}
          selection={selection}
          onCategorySelect={onCategorySelect}
        />
      </ul>
    </nav>
  );
}

// scrollIntoView는 문서까지 함께 움직이므로 목록을 감싼 상자만 스크롤해 고른 줄을 가운데에 둔다.
const scrollToSelectedLink = (tree: HTMLElement) => {
  const scrollBox = tree.closest(SCROLL_BOX_SELECTOR);
  const selectedLink = tree.querySelector('[aria-current="page"]');
  if (!scrollBox || !selectedLink) return;

  const boxRect = scrollBox.getBoundingClientRect();
  const linkRect = selectedLink.getBoundingClientRect();
  if (linkRect.top >= boxRect.top && linkRect.bottom <= boxRect.bottom) return;

  scrollBox.scrollTop += linkRect.top - boxRect.top - (boxRect.height - linkRect.height) / 2;
};

// 경로의 공백을 다듬으면 서로 다른 부모가 같아질 수 있어 실제 부모를 따라간다.
function getSelection(categories: CategoryResponse[], requestedPath: string) {
  const selected = requestedPath ? findCategoryByPath(categories, requestedPath) : undefined;
  const paths = new Set<string>();
  if (selected) {
    const byId = new Map(categories.map((category) => [category.id, category]));
    let node: CategoryResponse | undefined = selected;
    while (node && !paths.has(node.path)) {
      paths.add(node.path);
      node = node.parentId ? byId.get(node.parentId) : undefined;
    }
  }
  return { paths, selectedPath: requestedPath ? selected?.path : ALL_CATEGORIES_PATH, requestedPath };
}

type SelectionProps = {
  selection: ReturnType<typeof getSelection>;
  onCategorySelect?: (categoryPath: string) => void;
};

function CategoryItems({ nodes, selection, onCategorySelect }: SelectionProps & { nodes: CategoryTreeNode[] }) {
  return nodes.map(({ id, name, path, postCount, children }) => {
    const isExpanded = children.length > 0 && selection.paths.has(path);

    return (
      <li key={id} className="flex flex-col gap-1">
        <CategoryTreeLink
          categoryPath={path}
          label={name.trim()}
          postCount={postCount}
          selection={selection}
          onCategorySelect={onCategorySelect}
        />
        {isExpanded && (
          <ul className="flex flex-col gap-1 pl-3">
            <CategoryItems nodes={children} selection={selection} onCategorySelect={onCategorySelect} />
          </ul>
        )}
      </li>
    );
  });
}

type CategoryTreeLinkProps = SelectionProps & {
  categoryPath: string;
  label: string;
  postCount: number;
};

function CategoryTreeLink({ categoryPath, label, postCount, selection, onCategorySelect }: CategoryTreeLinkProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isSelected = categoryPath === selection.selectedPath;
  const isOnSelectedPath = isSelected || selection.paths.has(categoryPath);
  // 기존 주소로 들어온 경우 현재 줄은 그 주소를 유지하고, 다른 줄은 저장된 경로로 이동한다.
  const linkPath = isSelected ? selection.requestedPath : categoryPath;

  return (
    <Link
      href={getCategoryHref(pathname, searchParams, linkPath)}
      scroll={false}
      aria-label={`${label}, 글 ${postCount}개`}
      aria-current={isSelected ? 'page' : undefined}
      onClick={() => onCategorySelect?.(categoryPath)}
      className={cn(
        'hover:bg-foreground/5 hover:text-foreground focus-visible:ring-ring/50 flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors duration-150 ease-out focus-visible:ring-3 focus-visible:outline-none focus-visible:ring-inset md:min-h-9',
        isSelected && 'bg-foreground/10 hover:bg-foreground/10 font-bold',
        isOnSelectedPath ? 'text-foreground' : 'text-muted-foreground',
      )}
    >
      <span className="min-w-0 wrap-anywhere break-keep">{label}</span>
      <Badge variant="count" aria-hidden>
        {postCount}
      </Badge>
    </Link>
  );
}
