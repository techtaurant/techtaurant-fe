import { keepPreviousData } from '@tanstack/react-query';

import { getGetSearchSummaryApiQueryKey, useGetSearchSummaryApi } from '@/shared/api/generated';

// 묶음에는 메시지도 담기게 되므로, 추천하거나 지운 메시지를 함께 고치도록 메시지 조회의 앞부분으로 시작한다.
// 뒤에 API의 키를 이어야 글, 사람, 조직이 바뀐 뒤 다시 읽을 목록을 주소로 고를 때 함께 잡힌다.
export const getSearchSummaryQueryKey = (keyword: string) =>
  ['messages', ...getGetSearchSummaryApiQueryKey({ keyword })] as const;

// enabled가 false면 요청하지 않고 다른 곳이 읽어 온 묶음을 받기만 한다.
export const useGetSearchSummary = (keyword: string, { enabled = true } = {}) => {
  return useGetSearchSummaryApi(
    { keyword },
    {
      query: {
        enabled,
        placeholderData: keepPreviousData,
        queryKey: getSearchSummaryQueryKey(keyword),
        select: (response) => response.data,
      },
    },
  );
};
