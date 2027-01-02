import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@/app/globals.css';

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import { LoginFailureToast } from '@/features/auth';
import { RealtimeConnection } from '@/features/realtime';
import { ReactQueryProvider } from '@/shared/api/react-query-provider';
import { DEFAULT_SHARE_IMAGE_URL, IS_PRODUCTION, SITE_NAME, SITE_URL } from '@/shared/config';
import { jetBrainsMono, notoSerifKr } from '@/shared/config/fonts';
import { cn } from '@/shared/lib/cn';
import { GoogleAnalytics } from '@/shared/ui/analytics';
import { ModalProvider } from '@/shared/ui/modal';
import { ThemeProvider } from '@/shared/ui/theme-provider';
import { Toaster } from '@/shared/ui/toast';
import { TooltipProvider } from '@/shared/ui/tooltip';

// 공개 페이지는 robots를 따로 지정하지 않고 이 값을 상속한다. 상용이 아닌 환경은 검색에서 제외한다.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | 개발 경험과 기술 지식을 나누는 공간`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    'Buzzet은 개발 경험과 기술 지식을 공유하는 공간입니다. 다양한 기술 이야기와 문제 해결 경험을 만나보세요.',
  robots: { index: IS_PRODUCTION, follow: IS_PRODUCTION },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'ko_KR',
    images: [DEFAULT_SHARE_IMAGE_URL],
  },
  twitter: { card: 'summary_large_image' },
};

// 화면을 노치와 홈 표시줄 자리까지 넓힌다. 그 자리는 앱 셸이 safe-area 여백으로 비운다.
export const viewport: Viewport = { viewportFit: 'cover' };

type Props = {
  children: ReactNode;
};

export default function RootLayout({ children }: Props) {
  return (
    <html lang="ko" className={cn(jetBrainsMono.variable, notoSerifKr.variable)} suppressHydrationWarning>
      <body className="bg-background text-foreground antialiased">
        <ThemeProvider>
          <ReactQueryProvider>
            <RealtimeConnection />
            <TooltipProvider>
              <ModalProvider>
                {children}
                <Toaster />
                <LoginFailureToast />
              </ModalProvider>
            </TooltipProvider>
          </ReactQueryProvider>
        </ThemeProvider>
        {IS_PRODUCTION && <GoogleAnalytics />}
      </body>
    </html>
  );
}
