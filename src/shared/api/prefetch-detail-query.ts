import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { notFound } from 'next/navigation';

import { ApiError } from '@/shared/api/api-error';

type Params<T> = { queryKey: QueryKey; queryFn: () => Promise<T> };

// 404만 없는 화면으로 보낸다. 로그인 만료(401)와 그 밖의 실패는 브라우저가 로그인을 갱신한 뒤 다시 읽는다.
export const prefetchDetailQuery = async <T>(queryClient: QueryClient, { queryKey, queryFn }: Params<T>) => {
  try {
    return await queryClient.fetchQuery({ queryKey, queryFn });
  } catch (error) {
    if (error instanceof ApiError && error.httpStatus === 404) notFound();
    return undefined;
  }
};
