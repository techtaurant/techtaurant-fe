import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { prefetchUserOrganizations } from '@/entities/organization';
import { parsePostListFilters, prefetchGetPostList, toPostListApiParams } from '@/entities/post-list';
import { fetchUserProfile } from '@/entities/user';
import { getUserProfileApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { buildUserDetailMetadata, UserDetailView } from '@/views/user-detail';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { userId } = await params;
  if (!isUuid(userId)) notFound();

  const filters = parsePostListFilters(await searchParams);

  try {
    const response = await getUserProfileApi(userId, { cache: 'no-store' });

    return buildUserDetailMetadata(response.data, filters);
  } catch {
    return buildUserDetailMetadata(undefined, filters);
  }
}

export default async function Page({ params, searchParams }: Props) {
  const queryClient = new QueryClient();

  const { userId } = await params;
  if (!isUuid(userId)) notFound();

  const filters = parsePostListFilters(await searchParams);
  const options = { cache: 'no-store', cookieHeader: (await cookies()).toString() } as const;

  await Promise.all([
    fetchUserProfile(queryClient, { userId, options }),
    prefetchUserOrganizations(queryClient, { userId, options }),
  ]);

  if (!filters.categoryId) {
    await prefetchGetPostList(queryClient, {
      params: { ...toPostListApiParams(filters), authorId: userId },
      options,
    });
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <UserDetailView userId={userId} />
    </HydrationBoundary>
  );
}
