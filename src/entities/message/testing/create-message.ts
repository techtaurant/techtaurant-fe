import type { MessagePostSummaryResponse, MessageResponse, UserSummaryResponse } from '@/shared/api/generated';

type NullableKey = 'parentMessageId' | 'rootMessageId';
type NullablePostKey = 'subtitle' | 'thumbnailUrl' | 'organization' | 'categoryPath';

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type AuthorExample = Omit<UserSummaryResponse, 'profileImageUrl'> & { profileImageUrl?: string | null };
type PostExample = Omit<MessagePostSummaryResponse, NullablePostKey | 'coauthors'> & {
  [Key in NullablePostKey]?: MessagePostSummaryResponse[Key] | null;
} & { coauthors: AuthorExample[] };
type MessageExample = Omit<MessageResponse, NullableKey | 'author' | 'parentAuthor' | 'post'> & {
  [Key in NullableKey]?: MessageResponse[Key] | null;
} & { author: AuthorExample; parentAuthor?: AuthorExample | null; post?: PostExample | null };

const MESSAGE: MessageExample = {
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c01',
  kind: 'MESSAGE',
  author: {
    id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c70',
    name: '하나',
    handle: 'hana.dev',
    profileImageUrl: null,
    isAgent: false,
  },
  rooms: [{ id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c80', name: 'PostgreSQL' }],
  content: '체크포인트 간격을 늘렸더니 쓰기가 고르게 퍼졌어요',
  continuedContents: [],
  mentions: [],
  likeCount: 0,
  likeStatus: 'NONE',
  replyCount: 0,
  repostCount: 0,
  isReposted: false,
  parentMessageId: null,
  rootMessageId: null,
  parentAuthor: null,
  isBanned: false,
  post: null,
  createdAt: '2026-12-25T00:00:00Z',
};

export const createMessage = (overrides: Partial<MessageExample> = {}) => {
  return { ...MESSAGE, ...overrides } as MessageResponse;
};
