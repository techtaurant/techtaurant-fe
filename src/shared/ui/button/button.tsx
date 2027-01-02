import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib/cn';

const defaultButtonSize =
  'h-12 gap-1.5 px-4 text-sm md:h-10 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3';

const ghostButton =
  'hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50';

const buttonVariants = cva(
  "group/button focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding font-bold whitespace-nowrap transition-all outline-none select-none focus-visible:ring-3 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-3 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/80',
        outline:
          'border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary-hover aria-expanded:bg-secondary aria-expanded:text-secondary-foreground',
        ghost: ghostButton,
        sidebar:
          'hover:bg-sidebar-accent focus-visible:ring-sidebar-ring rounded-lg transition-colors duration-150 focus-visible:ring-2 active:translate-y-0 motion-reduce:transition-none',
        'ghost-muted': cn(ghostButton, 'opacity-50 hover:opacity-100'),
        destructive:
          'bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40',
      },
      dimWhenDisabled: { true: 'data-disabled:opacity-50' },
      size: {
        default: defaultButtonSize,
        xs: "h-6 gap-1 px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "text-control-sm h-7 gap-1 px-2.5 in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-9 gap-1.5 px-2.5 text-sm has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        icon: 'size-10 text-sm',
        'icon-sidebar': 'size-11 text-sm',
        // 터치 화면에서 44px 누름 영역을 지키고 넓은 화면에서는 40px로 줄인다.
        'icon-touch': 'size-11 text-sm md:size-10',
        'icon-xs': "size-6 text-sm in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-7 text-sm in-data-[slot=button-group]:rounded-lg',
        'input-xs': cn(
          defaultButtonSize,
          "rounded-input-addon-button h-6 gap-1 px-1.5 shadow-none md:h-6 [&>svg:not([class*='size-'])]:size-3.5",
        ),
        'input-sm': cn(defaultButtonSize, 'gap-2 shadow-none'),
        'input-icon-xs': cn(
          defaultButtonSize,
          'rounded-input-addon-button size-6 gap-2 p-0 shadow-none has-[>svg]:p-0 md:size-6',
        ),
        'input-icon-sm': cn(defaultButtonSize, 'size-8 gap-2 p-0 shadow-none has-[>svg]:p-0 md:size-8'),
        'input-composer': cn(
          defaultButtonSize,
          "size-11 gap-2 p-0 shadow-none has-[>svg]:p-0 md:size-10 [&>svg:not([class*='size-'])]:size-5",
        ),
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  dimWhenDisabled,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, dimWhenDisabled, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
