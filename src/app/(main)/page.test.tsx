import { permanentRedirect, redirect } from 'next/navigation';

import Home from '@/app/(main)/page';

// 실제 이동 함수처럼 오류를 던져 렌더링을 멈춘다.
jest.mock('next/navigation', () => {
  const stopRendering = () => {
    throw new Error('NEXT_REDIRECT');
  };

  return { permanentRedirect: jest.fn(stopRendering), redirect: jest.fn(stopRendering) };
});

describe('/ 페이지', () => {
  it('방문자를 글 목록으로 임시 이동시켜 브라우저가 이동을 기억하지 않게 한다', () => {
    expect(() => Home()).toThrow('NEXT_REDIRECT');

    expect(permanentRedirect).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith('/posts');
  });
});
