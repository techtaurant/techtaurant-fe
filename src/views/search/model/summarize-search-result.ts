import { FileText, type LucideIcon } from 'lucide-react';

import { formatRoomResultPeople } from '@/entities/room';
import type {
  SearchExcerptResponse,
  SearchLinkResponse,
  SearchOrganizationResponse,
  SearchPostResponse,
  SearchRoomResponse,
  SearchSummaryResponse,
  SearchUserResponse,
} from '@/shared/api/generated';
import { getLinkPath, getOrganizationPath, getPostPath, getProfilePath, getRoomPath } from '@/shared/config/navigation';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueNumber, type HueNumber } from '@/shared/lib/hue';
import { getLinkDomain } from '@/shared/lib/link-domain';
import { RESULT_TABS, type ResultTabId, type SearchResultTab } from '@/views/search/model/search-tabs';

export type SearchResultMark =
  | { icon: LucideIcon }
  | { shape: 'circle' | 'square'; imageUrl: string | null; text: string; hueNumber: HueNumber };

export type SearchResultSummary = {
  id: string;
  href: string;
  title: string;
  excerpt: SearchExcerptResponse | null;
  metaText: string;
  mark: SearchResultMark;
};

const formatCount = (count: number) => count.toLocaleString('ko-KR');

export const summarizePostResult = (post: SearchPostResponse): SearchResultSummary => {
  const ownerLabel = post.organizationName ?? `${post.authorName} 블로그`;

  return {
    id: post.id,
    href: getPostPath(post.id),
    title: post.title,
    excerpt: post.excerpt ?? null,
    metaText: `${ownerLabel} · ${post.readingMinutes}분 읽기`,
    mark: { icon: FileText },
  };
};

export const summarizeLinkResult = ({ id, title, canonicalUrl, excerpt }: SearchLinkResponse): SearchResultSummary => {
  const domain = getLinkDomain(canonicalUrl);
  return {
    id,
    href: getLinkPath(id),
    title,
    excerpt: excerpt ?? null,
    metaText: canonicalUrl.replace(/^https?:\/\//, ''),
    mark: { shape: 'square', imageUrl: null, text: getNameInitial(domain), hueNumber: getHueNumber(domain) },
  };
};

export const summarizeRoomResult = (room: SearchRoomResponse): SearchResultSummary => ({
  id: room.id,
  href: getRoomPath(room.id),
  title: room.name,
  excerpt: room.excerpt ?? null,
  metaText: formatRoomResultPeople(room),
  mark: { shape: 'square', imageUrl: null, text: '#', hueNumber: getHueNumber(room.id) },
});

export const summarizeOrganizationResult = (organization: SearchOrganizationResponse): SearchResultSummary => {
  const { id, name, excerpt, logoUrl, memberCount, followerCount } = organization;

  return {
    id,
    href: getOrganizationPath(id),
    title: name,
    excerpt: excerpt ?? null,
    metaText: `멤버 ${formatCount(memberCount)}명 · 팔로워 ${formatCount(followerCount)}`,
    mark: { shape: 'square', imageUrl: logoUrl ?? null, text: getNameInitial(name), hueNumber: getHueNumber(id) },
  };
};

export const summarizeUserResult = ({ user, excerpt, followerCount }: SearchUserResponse): SearchResultSummary => {
  const { id, name, handle, profileImageUrl } = user;

  return {
    id,
    href: getProfilePath(id),
    title: name,
    excerpt: excerpt ?? null,
    metaText: `@${handle} · 팔로워 ${formatCount(followerCount)}`,
    mark: {
      shape: 'circle',
      imageUrl: profileImageUrl ?? null,
      text: getNameInitial(name),
      hueNumber: getHueNumber(id),
    },
  };
};

export const summarizeSearchGroups = (summary: SearchSummaryResponse): Record<ResultTabId, SearchResultSummary[]> => ({
  posts: summary.posts.content.map(summarizePostResult),
  links: summary.links.content.map(summarizeLinkResult),
  rooms: summary.rooms.content.map(summarizeRoomResult),
  orgs: summary.organizations.content.map(summarizeOrganizationResult),
  people: summary.users.content.map(summarizeUserResult),
});

// 표에 없는 종류면 undefined다. 서버가 새 종류를 먼저 내보내도 화면이 깨지지 않는다.
export const findBestSearchResult = (
  summary: SearchSummaryResponse,
): { tab: SearchResultTab; result: SearchResultSummary } | undefined => {
  const tab = RESULT_TABS.find(({ resultType }) => resultType === summary.bestMatchType);
  if (!tab) return undefined;

  // 지운 글은 받아 둔 묶음에서 먼저 빠지므로 그 종류가 잠깐 비어 있을 수 있다.
  const [result] = summarizeSearchGroups(summary)[tab.id];
  return result && { tab, result };
};
