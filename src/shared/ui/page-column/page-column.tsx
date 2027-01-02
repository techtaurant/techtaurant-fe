import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';

import { cn } from '@/shared/lib/cn';

// 페이지의 가운데 열이다. 열 너비, 좌우 여백, 첫 콘텐츠의 위 시작 위치는 page-* 토큰이 정하고 화면은 덮어쓰지 않는다.
// inset="page"는 좌우와 위 여백, "gutter"는 좌우 여백만 두고, "none"은 자기 여백을 가진 행(메시지 카드 등)을 담는다.
const pageColumnVariants = cva('max-w-page-column mx-auto flex w-full min-w-0 flex-col', {
  variants: {
    inset: {
      page: 'px-page-gutter pt-page-top',
      gutter: 'px-page-gutter',
      none: '',
    },
  },
  defaultVariants: {
    inset: 'page',
  },
});

function PageColumn({
  className,
  inset,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof pageColumnVariants>) {
  return <div data-slot="page-column" className={cn(pageColumnVariants({ inset }), className)} {...props} />;
}

export { PageColumn };
