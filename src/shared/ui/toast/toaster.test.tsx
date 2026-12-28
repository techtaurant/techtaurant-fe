import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Link from 'next/link';

import { toast, Toaster } from '@/shared/ui/toast';

const findToast = async (message: string) => {
  const messageElement = await screen.findByText(message);

  return messageElement.closest('li')!;
};

const passTime = (milliseconds: number) => act(() => jest.advanceTimersByTimeAsync(milliseconds));

describe('토스트', () => {
  beforeAll(() => {
    window.matchMedia = jest.fn().mockReturnValue({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('링크를 넣으면 토스트 안에서 그 주소로 가는 링크를 누를 수 있다', async () => {
    render(<Toaster />);

    toast.success('프론트엔드 방에 올렸어요', { action: <Link href="/rooms">방에서 보기</Link> });

    const publishedToast = await findToast('프론트엔드 방에 올렸어요');
    expect(within(publishedToast).getByRole('link', { name: '방에서 보기' })).toHaveAttribute('href', '/rooms');
  });

  it('"되돌리기"를 누르면 되돌리는 일이 한 번 일어나고 토스트가 사라진다', async () => {
    const restoreReply = jest.fn();
    render(<Toaster />);

    toast.success('답글을 지웠어요', { action: { label: '되돌리기', onClick: restoreReply } });
    fireEvent.click(await screen.findByRole('button', { name: '되돌리기' }));

    await waitFor(() => expect(screen.queryByText('답글을 지웠어요')).not.toBeInTheDocument());
    expect(restoreReply).toHaveBeenCalledTimes(1);
  });

  it('두 개를 잇달아 띄우면 나중 것만 보인다', async () => {
    render(<Toaster />);

    toast.success('먼저 띄운 문구');
    toast.success('나중에 띄운 문구');

    expect(await findToast('나중에 띄운 문구')).toHaveAttribute('data-visible', 'true');
    expect(await findToast('먼저 띄운 문구')).toHaveAttribute('data-visible', 'false');
  });

  it('3.4초에는 남아 있고 4초에는 사라져 있다', async () => {
    jest.useFakeTimers();
    render(<Toaster />);

    toast.success('링크를 복사했어요');

    await passTime(3_400);
    expect(screen.getByText('링크를 복사했어요')).toBeInTheDocument();

    await passTime(600);
    expect(screen.queryByText('링크를 복사했어요')).not.toBeInTheDocument();
  });
});
