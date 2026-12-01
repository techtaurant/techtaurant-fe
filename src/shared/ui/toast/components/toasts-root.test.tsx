import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ToastsRoot } from '@/shared/ui/toast/components/toasts-root';
import { toast } from '@/shared/ui/toast/utils/toast';

describe('ToastsRoot', () => {
  it('액션 버튼을 누르면 onClick을 한 번 부르고 토스트가 사라진다', async () => {
    const onClick = jest.fn();
    render(<ToastsRoot />);

    act(() => {
      toast.success('시리즈에서 뺐어요', { action: { label: '되돌리기', onClick } });
    });
    await userEvent.click(screen.getByRole('button', { name: '되돌리기' }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('시리즈에서 뺐어요')).not.toBeInTheDocument();
  });

  it('액션이 없는 토스트에는 버튼이 없다', () => {
    render(<ToastsRoot />);

    act(() => {
      toast.error('시리즈에서 빼지 못했어요');
    });

    expect(screen.getByText('시리즈에서 빼지 못했어요')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('액션의 onClick에서 새 토스트를 띄워도 그 토스트는 남는다', async () => {
    render(<ToastsRoot />);

    act(() => {
      toast.success('시리즈에서 뺐어요', {
        action: { label: '되돌리기', onClick: () => toast.success('되돌렸어요') },
      });
    });
    await userEvent.click(screen.getByRole('button', { name: '되돌리기' }));

    expect(screen.getByText('되돌렸어요')).toBeInTheDocument();
  });
});
