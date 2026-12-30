import type { Metadata } from 'next';

import { LoginRequired } from '@/features/auth';
import { OrganizationCreateView } from '@/views/organization-create';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '조직 만들기', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <LoginRequired>
      <OrganizationCreateView />
    </LoginRequired>
  );
}
