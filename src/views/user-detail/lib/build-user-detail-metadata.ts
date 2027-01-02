import type { Metadata } from 'next';

import { CATEGORY_SEARCH_PARAM } from '@/entities/category';
import type { UserProfileResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';
import type { SearchParamsLike } from '@/shared/lib/search-params';
import { getSearchParamValue } from '@/shared/lib/search-params';
import { USER_PROFILE_POSTS_TAB } from '@/views/user-detail/model/user-profile-tabs';

const HIDDEN_USER_METADATA: Metadata = {
  title: '사용자',
  robots: { index: false, follow: false },
};

export const buildUserDetailMetadata = (
  profile: UserProfileResponse | undefined,
  searchParams: SearchParamsLike,
): Metadata => {
  if (!profile) {
    return HIDDEN_USER_METADATA;
  }

  const metadata: Metadata = {
    title: `${profile.name}의 글`,
    // 소개가 없을 때 빈 값을 넣으면 설명 태그가 사라진다. 키를 빼서 사이트 기본 설명을 물려받는다.
    ...(profile.bio && { description: profile.bio.replace(/\s+/g, ' ') }),
  };

  const tabValue = getSearchParamValue(searchParams, 'tab') ?? USER_PROFILE_POSTS_TAB.value;
  const category = getSearchParamValue(searchParams, CATEGORY_SEARCH_PARAM);

  if (tabValue !== USER_PROFILE_POSTS_TAB.value || category) {
    return { ...metadata, robots: { index: false, follow: true } };
  }

  return { ...metadata, alternates: { canonical: getProfilePath(profile.id) } };
};
