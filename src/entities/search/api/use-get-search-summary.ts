import { keepPreviousData } from '@tanstack/react-query';

import { useGetSearchSummaryApi } from '@/shared/api/generated';

// 묶음에는 메시지도 담기게 되므로, 추천하거나 지운 메시지를 함께 고치도록 메시지 조회의 앞부분으로 시작한다.
export const getSearchSummaryQueryKey = (keyword: string) => ['messages', 'search', 'summary', { keyword }] as const;

export const useGetSearchSummary = (keyword: string) => {
  return useGetSearchSummaryApi(
    { keyword },
    {
      query: {
        placeholderData: keepPreviousData,
        queryKey: getSearchSummaryQueryKey(keyword),
        select: (response) => response.data,
      },
    },
  );
};
