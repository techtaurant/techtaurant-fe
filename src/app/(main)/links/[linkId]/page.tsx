import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { fetchLinkDetail } from '@/entities/link';
import { getLinkContentDetailApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { buildLinkDetailMetadata, LinkDetailView } from '@/views/link-detail';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ linkId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { linkId } = await params;
  if (!isUuid(linkId)) notFound();

  const response = await getLinkContentDetailApi(linkId, { cache: 'no-store' }).catch(() => undefined);
  return buildLinkDetailMetadata(response?.data);
}

export default async function Page({ params }: Props) {
  const { linkId } = await params;
  if (!isUuid(linkId)) notFound();

  const client = new QueryClient();
  await fetchLinkDetail(client, linkId, { cookieHeader: (await cookies()).toString() });

  return (
    <HydrationBoundary state={dehydrate(client)}>
      <LinkDetailView key={linkId} linkId={linkId} />
    </HydrationBoundary>
  );
}
