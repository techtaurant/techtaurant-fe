import Link from 'next/link';
import { Fragment } from 'react';

import { getOwnerCategoryHref } from '@/entities/category/lib/category-href';
import { getCategoryAncestorPaths, splitCategoryPath } from '@/entities/category/lib/category-path';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from '@/shared/ui/breadcrumb';

const BREADCRUMB_LABEL = '글 주인과 카테고리';

export type CategoryOwner = { label: string; href: string };

type Props = {
  owner: CategoryOwner;
  // 빈 문자열이면 주인만 보인다.
  categoryPath: string;
};

export function CategoryBreadcrumb({ owner, categoryPath }: Props) {
  const segmentLabels = splitCategoryPath(categoryPath);
  const segmentCrumbs = getCategoryAncestorPaths(categoryPath).map((ancestorPath, index) => ({
    label: segmentLabels[index],
    href: getOwnerCategoryHref(owner.href, ancestorPath),
  }));

  return (
    <Breadcrumb aria-label={BREADCRUMB_LABEL}>
      <BreadcrumbList>
        {[owner, ...segmentCrumbs].map(({ label, href }, index) => (
          <Fragment key={href}>
            {index > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href={href} />}>{label}</BreadcrumbLink>
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
