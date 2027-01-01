import { dehydrate, QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

import { CATEGORY_SEARCH_PARAM, prefetchSearchCategories } from '@/entities/category';
import { prefetchUserOrganizations } from '@/entities/organization';
import { parsePostListFilters, prefetchGetUserPostList } from '@/entities/post-list';
import { fetchUserProfile } from '@/entities/user';
import { ApiError } from '@/shared/api/api-error';
import { getMeApi, getUserProfileApi, searchCategoriesApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { getSearchParamValue } from '@/shared/lib/search-params';
import {
  buildUserDetailMetadata,
  getCategoryIdRedirectPath,
  UserDetailView,
  UserHydrationBoundary,
} from '@/views/user-detail';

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

  const query = await searchParams;
  const { categoryId } = parsePostListFilters(query);
  if (categoryId) {
    // 만료된 쿠키를 넘기면 경로를 찾기도 전에 인증 오류가 난다.
    const categories = await searchCategoriesApi(userId, { path: '' }, { cache: 'no-store' })
      .then(({ data }) => data ?? [])
      .catch(() => []);
    redirect(getCategoryIdRedirectPath(userId, categories, categoryId));
  }

  const category = getSearchParamValue(query, CATEGORY_SEARCH_PARAM);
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
  if (hasPosts && !profile.isBanned) {
    const publishTarget = profile.personalPostCount > 0 ? 'PERSONAL' : 'ORGANIZATION';
    await Promise.all([
      profile.personalPostCount > 0 && prefetchSearchCategories(queryClient, userId, options),
      !category && prefetchGetUserPostList(queryClient, { userId, params: { publishTarget }, options }),
    ]);
  }

  return (
    <UserHydrationBoundary serverViewerId={serverViewerId} state={dehydrate(queryClient)}>
      <UserDetailView userId={userId} />
    </UserHydrationBoundary>
  );
}
