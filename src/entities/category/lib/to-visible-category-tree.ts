import type { CategoryTreeNode } from '@/entities/category/lib/to-category-tree';
import { toCategoryTree } from '@/entities/category/lib/to-category-tree';
import type { CategoryResponse } from '@/shared/api/generated';

const toVisibleNodes = (nodes: CategoryTreeNode[]): CategoryTreeNode[] => {
  return nodes
    .filter(({ postCount }) => postCount > 0)
    .sort((left, right) => right.postCount - left.postCount || left.name.localeCompare(right.name, 'ko'))
    .map((node) => ({ ...node, children: toVisibleNodes(node.children) }));
};

// 글이 있는 카테고리만 단계마다 글이 많은 순서로, 글 수가 같으면 이름 순서로 늘어놓는다.
export const toVisibleCategoryTree = (categories: CategoryResponse[]) => toVisibleNodes(toCategoryTree(categories));
