import { getGetSeriesDetailApiQueryKey, useGetSeriesDetailApi } from '@/shared/api/generated';

export const getSeriesDetailQueryKey = (seriesId: string) => {
  return getGetSeriesDetailApiQueryKey(seriesId);
};

export const useGetSeriesDetail = (seriesId: string) => {
  return useGetSeriesDetailApi(seriesId, {
    query: {
      queryKey: getSeriesDetailQueryKey(seriesId),
      select: (response) => response.data,
    },
  });
};
