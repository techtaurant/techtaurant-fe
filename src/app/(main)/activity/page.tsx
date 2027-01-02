import type { Metadata } from 'next';

import { LoginRequired } from '@/features/auth';
import { ActivityView } from '@/views/activity';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '활동',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <LoginRequired>
      <ActivityView />
    </LoginRequired>
  );
}
