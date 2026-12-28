/**
 * @jest-environment node
 */
import { dehydrate, QueryClient } from '@tanstack/react-query';
import { notFound } from 'next/navigation';

import { customFetch } from '@/shared/api/custom-fetch';
import { prefetchDetailQuery } from '@/shared/api/prefetch-detail-query';

// 실제 notFound처럼 오류를 던져 렌더링을 멈춘다.
jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

const queryKey = ['detail', 'detail-id'];

const prefetchDetail = (queryClient: QueryClient) => {
  return prefetchDetailQuery(queryClient, { queryKey, queryFn: () => customFetch('/open-api/details/detail-id') });
};

describe('서버에서 읽는 상세', () => {
  const fetchMock = jest.spyOn(global, 'fetch');

  beforeEach(() => {
    jest.mocked(notFound).mockClear();
  });

  afterAll(() => {
    fetchMock.mockRestore();
  });

  it('읽기에 성공하면 응답을 돌려주고 브라우저에 넘길 데이터에 담는다', async () => {
    const detailResponse = { status: 0, data: { id: 'detail-id' }, message: '' };
    fetchMock.mockResolvedValue(Response.json(detailResponse));
    const queryClient = new QueryClient();

    await expect(prefetchDetail(queryClient)).resolves.toEqual(detailResponse);

    const dehydratedQueries = dehydrate(queryClient).queries;
    expect(dehydratedQueries).toHaveLength(1);
    expect(dehydratedQueries[0]).toMatchObject({ queryKey, state: { data: detailResponse } });
  });

  it('없는 대상이면 없는 화면으로 보낸다', async () => {
    fetchMock.mockResolvedValue(Response.json({ status: 4004, data: null, message: '없음' }, { status: 404 }));

    await expect(prefetchDetail(new QueryClient())).rejects.toThrow('NEXT_NOT_FOUND');

    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it.each([401, 500])('%i 오류면 화면을 멈추지 않고 브라우저가 다시 읽게 둔다', async (httpStatus) => {
    fetchMock.mockResolvedValue(Response.json({ status: 9999, data: null, message: '실패' }, { status: httpStatus }));
    const queryClient = new QueryClient();

    await expect(prefetchDetail(queryClient)).resolves.toBeUndefined();

    expect(notFound).not.toHaveBeenCalled();
    expect(dehydrate(queryClient).queries).toEqual([]);
  });
});
