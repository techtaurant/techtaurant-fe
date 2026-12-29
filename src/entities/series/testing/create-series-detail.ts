import type { SeriesDetailResponse } from '@/shared/api/generated';

type NullableKey = 'description' | 'organization';

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type SeriesDetailExample = Omit<SeriesDetailResponse, NullableKey> & {
  [Key in NullableKey]: NonNullable<SeriesDetailResponse[Key]> | null;
};

const SERIES_DETAIL: SeriesDetailExample = {
  id: '01a2bde1-eca1-7b2e-90d1-22150c7d3920',
  title: '운영 DB 일지',
  description: null,
  organization: null,
  creatorId: '01a2bde1-eca1-7b2e-90d1-22150c7d3919',
  creatorName: '김디비',
  creatorProfileImageUrl: '',
  canEdit: false,
  canDelete: false,
  canEditPosts: false,
  posts: [],
  postRanks: [],
  updatedAt: '2026-06-01T00:00:00Z',
};

export const createSeriesDetail = (overrides: Partial<SeriesDetailExample> = {}) => {
  return { ...SERIES_DETAIL, ...overrides } as SeriesDetailResponse;
};
