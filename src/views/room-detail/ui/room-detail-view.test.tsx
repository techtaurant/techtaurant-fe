import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

import { RoomDetailView } from '@/views/room-detail/ui/room-detail-view';

const originalFetch = global.fetch;

// 401이면 토큰을 새로 받을지 보려고 본문을 한 번 더 읽으므로 clone도 둔다.
const failWith = (status: number) => {
  const response = { ok: false, status, json: async () => ({ status: 998, data: null, message: '실패' }) };
  global.fetch = async () => ({ ...response, clone: () => response }) as unknown as Response;
};

const renderView = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RoomDetailView roomId="01a2c4f0-5b1e-7c3a-8d20-6f1e9a4b7c01" />
    </QueryClientProvider>,
  );

describe('방 상세 화면', () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('방이 없다는 답(404)을 받으면 방을 찾을 수 없다고 알리고 방 목록으로 가는 링크를 둔다', async () => {
    failWith(404);

    renderView();

    expect(await screen.findByRole('heading', { level: 1, name: '방을 찾을 수 없어요' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '방 둘러보기' })).toHaveAttribute('href', '/rooms');
  });

  it.each([401, 500])('%i 오류는 없는 방으로 보이지 않고, 불러오지 못했다며 다시 시도하게 한다', async (status) => {
    failWith(status);

    renderView();

    expect(await screen.findByText('방을 불러오지 못했어요.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
    expect(screen.queryByText('방을 찾을 수 없어요')).not.toBeInTheDocument();
  });
});
