import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useCreateMessage, useCreateMessageReply } from '@/entities/message';

const MESSAGE = { roomIds: ['room-id'], content: '안녕하세요', continuedContents: [] };
const REPLY = { content: '저도요' };

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const renderHooks = () => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => ({ message: useCreateMessage(), reply: useCreateMessageReply() }), { wrapper });

  return [
    () => result.current.message.mutateAsync({ data: MESSAGE }),
    () => result.current.reply.mutateAsync({ messageId: 'i1', data: REPLY }),
  ];
};

describe('메시지와 답글 쓰기', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = fetchMock.mockReset();
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    global.fetch = originalFetch;
  });

  it.each([
    ['메시지', 0, '/api/messages', MESSAGE],
    ['답글', 1, '/api/messages/i1/replies', REPLY],
  ])('%s: 연결이 끊긴 채 보내면 바로 실패하고, 다시 이어져도 저절로 보내지 않는다', async (_, index, path, body) => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const send = renderHooks()[index];
    onlineManager.setOnline(false);
    const handleSettled = jest.fn();

    await act(async () => {
      send().then(handleSettled, handleSettled);
      await new Promise<void>((resolve) => setTimeout(resolve));
    });
    expect(handleSettled).toHaveBeenCalledWith(expect.any(TypeError));

    await act(async () => {
      onlineManager.setOnline(true);
      await new Promise<void>((resolve) => setTimeout(resolve));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url).endsWith(path)).toBe(true);
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify(body) });
  });
});
