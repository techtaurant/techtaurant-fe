import type { SeriesListItemResponse } from '@/shared/api/generated';

type NullableKey = 'description';

// BE는 비어 있는 값을 null로 보내지만 스펙으로 만든 타입에는 null이 없어, 예시 값에서만 실제 응답대로 적는다.
type SeriesListItemExample = Omit<SeriesListItemResponse, NullableKey> & {
  [Key in NullableKey]: NonNullable<SeriesListItemResponse[Key]> | null;
};

const SERIES_LIST_ITEM: SeriesListItemExample = {
  id: '01a2bde1-eca1-7b2e-90d1-22150c7d3920',
  title: '운영 DB 일지',
  description: null,
  postCount: 0,
  coverImageUrls: [],
  creatorId: '01a2bde1-eca1-7b2e-90d1-22150c7d3919',
  creatorName: '김디비',
  creatorProfileImageUrl: '',
  canEdit: false,
  canDelete: false,
  updatedAt: '2026-06-01T00:00:00Z',
};

export const createSeriesListItem = (overrides: Partial<SeriesListItemExample> = {}) => {
  return { ...SERIES_LIST_ITEM, ...overrides } as SeriesListItemResponse;
};
