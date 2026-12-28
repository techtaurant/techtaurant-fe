'use client';

import { CircleCheck, Info, LoaderCircle, OctagonX, TriangleAlert } from 'lucide-react';
import { useTheme } from 'next-themes';
import type { CSSProperties } from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

// 화면 위에 붙은 헤더를 가리지 않는 자리다.
const TOASTER_OFFSET = { top: 'calc(var(--app-header-height) + 1rem)' };

const TOAST_ICONS = {
  success: <CircleCheck className="size-4" />,
  info: <Info className="size-4" />,
  warning: <TriangleAlert className="size-4" />,
  error: <OctagonX className="size-4" />,
  loading: <LoaderCircle className="size-4 animate-spin" />,
};

const TOASTER_STYLE = {
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
  '--border-radius': 'var(--radius)',
  // Sonner는 시스템 글꼴을 지정하므로 앱 글꼴을 물려받게 한다.
  fontFamily: 'inherit',
} as CSSProperties;

// Sonner의 CSS는 레이어 밖에 있어 클래스에 !를 붙여야 이긴다. 다크에서 muted는 토스트 표면과 같은 색이라 hover는 accent를 쓴다.
const TOAST_OPTIONS: ToasterProps['toastOptions'] = {
  classNames: {
    actionButton:
      'rounded-full! border! border-border! bg-popover! text-popover-foreground! hover:bg-accent! focus-visible:ring-2! focus-visible:ring-ring',
  },
};

export function Toaster() {
  const { theme = 'system' } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      position="top-center"
      offset={TOASTER_OFFSET}
      mobileOffset={TOASTER_OFFSET}
      visibleToasts={1}
      duration={3500}
      containerAriaLabel="알림 메시지"
      icons={TOAST_ICONS}
      style={TOASTER_STYLE}
      toastOptions={TOAST_OPTIONS}
    />
  );
}
