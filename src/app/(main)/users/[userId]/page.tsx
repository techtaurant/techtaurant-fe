import { dehydrate, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { prefetchUserOrganizations } from '@/entities/organization';
import { parsePostListFilters, prefetchGetUserPostList } from '@/entities/post-list';
import { fetchUserProfile } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { getMeApi, getUserProfileApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { buildUserDetailMetadata, UserDetailView, UserHydrationBoundary } from '@/views/user-detail';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { userId } = await params;
  if (!isUuid(userId)) notFound();

  const userSearchParams = await searchParams;

  try {
    const response = await getUserProfileApi(userId, { cache: 'no-store' });

    return buildUserDetailMetadata(response.data, userSearchParams);
  } catch {
    return buildUserDetailMetadata(undefined, userSearchParams);
  }
}

export default async function Page({ params, searchParams }: Props) {
  const queryClient = new QueryClient();

  const { userId } = await params;
  if (!isUuid(userId)) notFound();

  const { categoryId } = parsePostListFilters(await searchParams);
  const options = { cache: 'no-store', cookieHeader: (await cookies()).toString() } as const;

  const [profileResponse, serverViewerId] = await Promise.all([
    fetchUserProfile(queryClient, { userId, options }),
    getMeApi(options)
      .then(({ data }) => data?.id)
      .catch((error: unknown) => (error instanceof ApiError && error.httpStatus === 401 ? null : undefined)),
    prefetchUserOrganizations(queryClient, { userId, options }),
  ]);

  const profile = profileResponse?.data;
  const hasPosts = !!profile && profile.personalPostCount + profile.organizationPostCount > 0;

  // 차단한 사람의 빈 목록을 담아 보내면, 차단을 풀어도 글이 없는 것으로 보인다.
  if (hasPosts && !profile.isBanned && !categoryId) {
    const publishTarget = profile.personalPostCount > 0 ? 'PERSONAL' : 'ORGANIZATION';
    await prefetchGetUserPostList(queryClient, { userId, params: { publishTarget }, options });
  }

  return (
    <UserHydrationBoundary serverViewerId={serverViewerId} state={dehydrate(queryClient)}>
      <UserDetailView userId={userId} />
    </UserHydrationBoundary>
  );
}
