'use client';

import { Toggle as TogglePrimitive } from '@base-ui/react/toggle';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib/cn';

const toggleVariants = cva(
  "group/toggle hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-pressed:bg-muted data-[state=on]:bg-muted dark:aria-invalid:ring-destructive/40 inline-flex items-center justify-center gap-1 rounded-lg font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border-input hover:bg-muted border bg-transparent',
        // 메시지 카드 액션: 아이콘만 있는 원형이고, 켜지면 배경 없이 그린(--primary-text)으로 바뀐다.
        action:
          'dark:hover:bg-muted/50 aria-pressed:text-primary-text aria-pressed:hover:text-primary-text rounded-full bg-transparent aria-pressed:bg-transparent',
        // 필터와 선택 칩: 알약이고, 안 고른 칩은 표면색, 고른 칩은 반전색(다크에서 흰 배경과 검정 글자)이다.
        chip: 'bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground/90 aria-pressed:hover:text-background rounded-full',
      },
      size: {
        default: 'h-8 min-w-8 px-2.5 text-sm has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        sm: "text-control-sm h-7 min-w-7 rounded-md px-2.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-9 min-w-9 px-2.5 text-sm has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        // 아이콘 Button(size="icon")과 같은 40px 높이다. 수가 붙으면 오른쪽으로 넓어진다.
        action: 'h-10 min-w-10 px-2.5 text-sm',
        // 모바일은 터치 영역 44px, 768px 이상은 36px이다.
        chip: 'h-11 gap-2 px-4 text-sm md:h-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Toggle({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  return <TogglePrimitive data-slot="toggle" className={cn(toggleVariants({ variant, size, className }))} {...props} />;
}

export { Toggle, toggleVariants };
