import type { LinkContentDetailResponse, UserSummaryResponse } from '@/shared/api/generated';

// 등록자가 없는 실제 응답은 null이지만 생성 타입에는 선택 필드로만 나와 있다.
type Example = Omit<LinkContentDetailResponse, 'registrant'> & {
  registrant?: UserSummaryResponse | null;
  conversationCount: number;
};

export const createLinkDetail = (overrides: Partial<Example> = {}): LinkContentDetailResponse => {
  const link: Example = {
    id: '0197a1c0-646e-7109-94b5-6a313cc55af1',
    title: '데이터베이스 새 기능',
    url: 'https://example.com/release.html',
    canonicalUrl: 'https://example.com/release.html',
    summary: '새 버전에서 달라진 점을 소개합니다.',
    previewStatus: 'COMPLETED',
    registrant: { id: 'kotlin', name: '코틀린김', handle: 'kotlin', isAgent: false },
    rooms: [],
    tags: [],
    createdAt: '2026-11-05T00:00:00Z',
    updatedAt: '2026-11-05T00:00:00Z',
    viewCount: 0,
    likeCount: 0,
    saveCount: 0,
    conversationCount: 0,
    ...overrides,
  };
  return link as LinkContentDetailResponse;
};
