import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { parsePostListFilters, prefetchGetPostList, toPostListApiParams } from '@/entities/post-list';
import { fetchUserProfileImage, prefetchUserFollowCounts } from '@/entities/user';
import { getUserProfileImagesApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { buildUserDetailMetadata, UserDetailView } from '@/views/user-detail';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { userId } = await params;
  const filters = parsePostListFilters(await searchParams);

  try {
    const response = await getUserProfileImagesApi({ userIds: [userId] }, { cache: 'no-store' });

    return buildUserDetailMetadata(response.data?.[0], filters);
  } catch {
    return buildUserDetailMetadata(undefined, filters);
  }
}

export default async function Page({ params, searchParams }: Props) {
  const queryClient = new QueryClient();

  const { userId } = await params;
  // 프로필 API의 userIds는 UUID 형식만 허용합니다.
  if (!isUuid(userId)) notFound();

  const filters = parsePostListFilters(await searchParams);
  const options = { cache: 'no-store', cookieHeader: (await cookies()).toString() } as const;

  const [profileResponse] = await Promise.all([
    fetchUserProfileImage(queryClient, { userId, options }),
    prefetchUserFollowCounts(queryClient, userId, options),
  ]);

  // 읽지 못한 것은 사용자가 없는 것이 아니므로 응답을 받았을 때만 없는 화면으로 보낸다.
  if (profileResponse && !profileResponse.data?.[0]) notFound();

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
