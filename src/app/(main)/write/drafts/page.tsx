import type { Metadata } from 'next';

import { LoginRequired } from '@/features/auth';
import { PostWriteDraftListView } from '@/views/post-write';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '임시저장',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <LoginRequired>
      <PostWriteDraftListView />
    </LoginRequired>
  );
}
