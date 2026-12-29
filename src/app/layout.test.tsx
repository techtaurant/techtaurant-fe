import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

import RootLayout from '@/app/layout';

jest.mock('next-themes', () => ({
  ThemeProvider: ({ children }: { children: ReactNode }) => children,
  useTheme: () => ({ theme: 'light' }),
}));

const LOGIN_FAILURE_MESSAGE = '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.';
const MESSAGE_IN_ADDRESS = '누구나 주소에 적을 수 있는 글';

describe('로그인에 실패하고 돌아온 화면', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('정해진 안내를 한 번 보이고, 주소에서 실패 정보만 지운다', async () => {
    const searchParams = new URLSearchParams({ error: '4003', message: MESSAGE_IN_ADDRESS, sort: 'LATEST' });
    window.history.replaceState(null, '', `/posts?${searchParams}`);

    render(<RootLayout>글 목록</RootLayout>, { container: document });

    expect(await screen.findAllByText(LOGIN_FAILURE_MESSAGE)).toHaveLength(1);
    expect(window.location.pathname).toBe('/posts');
    expect(window.location.search).toBe('?sort=LATEST');
    expect(document.body).not.toHaveTextContent(MESSAGE_IN_ADDRESS);
  });
});
