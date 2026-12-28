import { render, waitFor } from '@testing-library/react';

import { ThemeProvider } from '@/shared/ui/theme-provider/theme-provider';

const originalMatchMedia = window.matchMedia;

// jsdom에는 matchMedia가 없다. 시스템 설정을 라이트로 두어, 기본값 다크가 시스템 설정을 따른 결과가 아님을 함께 확인한다.
const stubSystemLightPreference = () => {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  });
};

const renderThemeProvider = () => {
  render(
    <ThemeProvider>
      <p>내용</p>
    </ThemeProvider>,
  );
};

describe('ThemeProvider', () => {
  beforeEach(() => {
    stubSystemLightPreference();
    localStorage.clear();
    document.documentElement.className = '';
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('고른 테마가 없으면 시스템 설정이 라이트여도 다크로 보인다', async () => {
    renderThemeProvider();

    await waitFor(() => expect(document.documentElement).toHaveClass('dark'));
    expect(document.documentElement).not.toHaveClass('light');
  });

  it('라이트를 고른 적이 있으면 라이트로 보인다', async () => {
    localStorage.setItem('theme', 'light');

    renderThemeProvider();

    await waitFor(() => expect(document.documentElement).toHaveClass('light'));
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('다크를 고른 적이 있으면 다크로 보인다', async () => {
    localStorage.setItem('theme', 'dark');

    renderThemeProvider();

    await waitFor(() => expect(document.documentElement).toHaveClass('dark'));
    expect(document.documentElement).not.toHaveClass('light');
  });

  it('시스템 설정 따르기를 고른 적이 있으면 시스템 설정대로 라이트로 보인다', async () => {
    localStorage.setItem('theme', 'system');

    renderThemeProvider();

    await waitFor(() => expect(document.documentElement).toHaveClass('light'));
    expect(document.documentElement).not.toHaveClass('dark');
  });
});
