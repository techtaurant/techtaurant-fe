import type { PostListItemResponse } from '@/shared/api/generated';

type NullableKey = 'subtitle' | 'organization' | 'category';

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type PostListItemExample = Omit<PostListItemResponse, NullableKey> & {
  [Key in NullableKey]: NonNullable<PostListItemResponse[Key]> | null;
};

const POST_LIST_ITEM: PostListItemExample = {
  id: '01a2bde1-eca1-7b2e-90d1-22150c7d3918',
  title: 'PostgreSQL 비동기 I/O',
  subtitle: null,
  content: '',
  readingMinutes: 7,
  authorId: '01a2bde1-eca1-7b2e-90d1-22150c7d3919',
  authorName: '김디비',
  authorProfileImageUrl: '',
  organization: null,
  coauthors: [],
  thumbnailUrl: 'https://example.com/default-thumbnail.png',
  hasThumbnail: false,
  category: null,
  isRead: false,
  tags: [],
  viewCount: 0,
  likeCount: 0,
  commentCount: 0,
  seriesCount: 0,
  status: 'PUBLISHED',
  canEdit: false,
  canDelete: false,
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-01T00:00:00Z',
};

export const createPostListItem = (overrides: Partial<PostListItemExample> = {}) => {
  return { ...POST_LIST_ITEM, ...overrides } as PostListItemResponse;
};
