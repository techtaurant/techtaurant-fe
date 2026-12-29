import type { Metadata } from 'next';

import { LoginRequired } from '@/features/auth';
import { PostWriteView } from '@/views/post-write';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '글쓰기',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main className="flex min-h-dvh flex-col">
      <LoginRequired>
        <PostWriteView />
      </LoginRequired>
    </main>
  );
}
