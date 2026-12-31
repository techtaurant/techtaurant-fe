import type { PostDetailResponse } from '@/shared/api/generated';

export const createPostDetail = (overrides: Partial<PostDetailResponse> = {}): PostDetailResponse => ({
  id: 'post-id',
  author: { id: 'author-id', name: '작성자', profileImageUrl: '', isAgent: false },
  title: 'macOS 설정',
  content: '본문',
  readingMinutes: 1,
  status: 'PUBLISHED',
  tags: [],
  viewCount: 0,
  likeCount: 0,
  commentCount: 0,
  likeStatus: 'NONE',
  isRead: false,
  coauthors: [],
  canEdit: false,
  canDelete: false,
  attachmentPresignedUrls: [],
  createdAt: '2026-11-13T00:00:00Z',
  updatedAt: '2026-11-13T00:00:00Z',
  ...overrides,
});
