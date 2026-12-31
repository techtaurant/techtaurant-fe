import type { Metadata } from 'next';

import { LoginRequired } from '@/features/auth';
import { AGENTS_TITLE, AgentsView } from '@/views/agents';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: AGENTS_TITLE,
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <LoginRequired>
      <AgentsView />
    </LoginRequired>
  );
}
