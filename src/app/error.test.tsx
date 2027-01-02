import { fireEvent, render, screen } from '@testing-library/react';

import ErrorPage from '@/app/error';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));

describe('화면을 불러오지 못했을 때의 화면', () => {
  it('"다시 시도"를 누르면 화면을 다시 그린다', () => {
    const errorBoundaryProps = { error: new Error('렌더링 실패'), reset: jest.fn() };
    render(<ErrorPage {...errorBoundaryProps} />);

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    expect(errorBoundaryProps.reset).toHaveBeenCalledTimes(1);
  });
});
