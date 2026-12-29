import type { Metadata } from 'next';

import type { PostListFilters } from '@/entities/post-list';
import { isDefaultPostListFilters } from '@/entities/post-list';
import type { UserProfileResponse } from '@/shared/api/generated';
import { getProfilePath } from '@/shared/config/navigation';

const HIDDEN_USER_METADATA: Metadata = {
  title: '사용자',
  robots: { index: false, follow: false },
};

export const buildUserDetailMetadata = (
  profile: UserProfileResponse | undefined,
  filters: PostListFilters,
): Metadata => {
  if (!profile) {
    return HIDDEN_USER_METADATA;
  }

  const metadata: Metadata = {
    title: `${profile.name}의 글`,
    // 소개가 없을 때 빈 값을 넣으면 설명 태그가 사라진다. 키를 빼서 사이트 기본 설명을 물려받는다.
    ...(profile.bio && { description: profile.bio.replace(/\s+/g, ' ') }),
  };

  if (!isDefaultPostListFilters(filters)) {
    return { ...metadata, robots: { index: false, follow: true } };
  }

  return { ...metadata, alternates: { canonical: getProfilePath(profile.id) } };
};
