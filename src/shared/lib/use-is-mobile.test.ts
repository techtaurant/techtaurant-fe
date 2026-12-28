import { renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { useIsMobile } from '@/shared/lib/use-is-mobile';

const ViewportName = () => (useIsMobile() ? '휴대폰' : '데스크톱');

describe('useIsMobile', () => {
  it('화면 폭이 767px이면 휴대폰이고 768px이면 휴대폰이 아니다', () => {
    stubViewportWidth(767);
    const { result: isMobileAt767 } = renderHook(() => useIsMobile());

    stubViewportWidth(768);
    const { result: isMobileAt768 } = renderHook(() => useIsMobile());

    expect(isMobileAt767.current).toBe(true);
    expect(isMobileAt768.current).toBe(false);
  });

  it('서버에서 그릴 때는 화면 폭을 모르므로 데스크톱으로 본다', () => {
    stubViewportWidth(767);

    const serverHtml = renderToString(createElement(ViewportName));

    expect(serverHtml).toBe('데스크톱');
  });
});
