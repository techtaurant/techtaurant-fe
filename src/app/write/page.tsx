import type { Metadata, Viewport } from 'next';

import { LoginRequired } from '@/features/auth';
import { PostWriteView } from '@/views/post-write';
import { OrganizationQueryReset } from '@/widgets/app-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '글쓰기',
  robots: { index: false, follow: false },
};

// 셸 밖의 화면은 노치 자리를 비우지 않으므로 브라우저에 맡긴다.
export const viewport: Viewport = { viewportFit: 'auto' };

export default function Page() {
  return (
    <main className="flex min-h-dvh flex-col">
      <OrganizationQueryReset />
      <LoginRequired>
        <PostWriteView />
      </LoginRequired>
    </main>
  );
}
