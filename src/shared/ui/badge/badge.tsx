import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib/cn';
import type { HueNumber } from '@/shared/lib/hue';
import { getHueBackgroundClass } from '@/shared/lib/hue';

const badgeVariants = cva(
  'group/badge focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:ring-3 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3!',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground [a]:hover:bg-primary/80',
        secondary: 'bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80',
        destructive:
          'bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20',
        outline: 'border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground',
        ghost: 'hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50',
        // 칩 오른쪽의 글 수: 배경 없이 보조색 글자다. 고른 칩(반전색) 위에서는 반전 배경에 맞춘 보조색으로 바뀐다.
        count: 'text-muted-foreground group-aria-pressed/toggle:text-background/70 h-auto p-0',
        // 조직 멤버 탭의 관리자 배지: outline보다 또렷하게 본문 글자색 테두리로 구분한다(다크 흰색, 라이트 검정).
        'outline-strong': 'border-foreground text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

type BadgeVariant = VariantProps<typeof badgeVariants>['variant'];
type BadgeAppearance =
  | { variant: 'outline'; hue?: HueNumber }
  | { variant?: Exclude<BadgeVariant, 'outline'>; hue?: never };

function Badge({
  className,
  variant = 'default',
  hue,
  render,
  ...props
}: useRender.ComponentProps<'span'> & BadgeAppearance) {
  return useRender({
    defaultTagName: 'span',
    props: mergeProps<'span'>(
      {
        className: cn(badgeVariants({ variant }), hue && getHueBackgroundClass(hue), className),
      },
      props,
    ),
    render,
    state: {
      slot: 'badge',
      variant,
    },
  });
}

export { Badge, badgeVariants };
