import Image from 'next/image';

import { cn } from '@/shared/lib/cn';

type Props = {
  wordmark?: boolean;
  hoverSwitch?: boolean;
};

const IMAGE_CLASS_NAME =
  'absolute left-1/2 h-6 w-auto -translate-x-1/2 transition-opacity duration-150 ease-in-out motion-reduce:transition-none';

// 서버는 사용자의 테마를 모르므로 그림 네 개를 모두 그리고 CSS로 하나만 보인다.
// 테마를 바꾸는 순간 로고가 비지 않도록 숨은 그림도 eager로 미리 받는다.
export function LogoMark({ wordmark = false, hoverSwitch = false }: Props) {
  const wordmarkOpacity = wordmark ? 'opacity-100' : 'opacity-0';
  const markOpacity = wordmark ? 'opacity-0' : 'opacity-100';

  return (
    <span
      aria-hidden
      className={cn(
        'relative flex h-8 shrink-0 items-center justify-center',
        'ease-sidebar transition-(--transition-width) duration-(--duration-sidebar-width) motion-reduce:transition-none',
        wordmark ? 'w-22.5' : 'w-12.5',
        hoverSwitch && [
          'transition-opacity duration-150 ease-in-out motion-reduce:transition-none',
          'group-hover/brand-toggle:opacity-0 group-focus-visible/brand-toggle:opacity-0',
        ],
      )}
    >
      <Image
        src="/brand/buzzet-black.svg"
        alt=""
        width={643}
        height={172}
        loading="eager"
        className={cn(IMAGE_CLASS_NAME, 'dark:hidden', wordmarkOpacity)}
      />
      <Image
        src="/brand/buzzet-white.svg"
        alt=""
        width={643}
        height={172}
        loading="eager"
        className={cn(IMAGE_CLASS_NAME, 'hidden dark:block', wordmarkOpacity)}
      />
      <Image
        src="/brand/bzz-black.svg"
        alt=""
        width={362}
        height={172}
        loading="eager"
        className={cn(IMAGE_CLASS_NAME, 'dark:hidden', markOpacity)}
      />
      <Image
        src="/brand/bzz-white.svg"
        alt=""
        width={362}
        height={172}
        loading="eager"
        className={cn(IMAGE_CLASS_NAME, 'hidden dark:block', markOpacity)}
      />
    </span>
  );
}
