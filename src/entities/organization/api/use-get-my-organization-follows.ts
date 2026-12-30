import type { ApiError } from '@/shared/api/api-error';
import {
  getGetMyOrganizationFollowsApiQueryKey,
  type PostOrganizationResponse,
  useGetMyOrganizationFollowsApi,
} from '@/shared/api/generated';

type Params = { enabled?: boolean };

export const getMyOrganizationFollowsQueryKey = () => getGetMyOrganizationFollowsApiQueryKey();

export const useGetMyOrganizationFollows = ({ enabled = true }: Params = {}) =>
  useGetMyOrganizationFollowsApi<PostOrganizationResponse[], ApiError>({
    query: { enabled, staleTime: 0, select: (response) => response.data ?? [] },
  });
