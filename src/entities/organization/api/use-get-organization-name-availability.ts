import { useGetNameAvailabilityApi } from '@/shared/api/generated';

export const useGetOrganizationNameAvailability = (name: string, excludeOrganizationId?: string) => {
  const { data, isSuccess, isFetching } = useGetNameAvailabilityApi(
    { name, excludeOrganizationId },
    { query: { enabled: !!name, staleTime: 0, retry: false, select: (response) => response.data } },
  );

  // 재확인 중이거나 실패했을 때 남아 있는 이전 응답으로 저장을 막지 않는다.
  return isSuccess && !isFetching ? data?.isAvailable : undefined;
};
