import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';

describe('stubViewportWidth', () => {
  it('80rem 조건은 1280px부터 참이다', () => {
    stubViewportWidth(1279);
    const isMatchedAt1279 = window.matchMedia('(min-width: 80rem)').matches;

    stubViewportWidth(1280);
    const isMatchedAt1280 = window.matchMedia('(min-width: 80rem)').matches;

    expect(isMatchedAt1279).toBe(false);
    expect(isMatchedAt1280).toBe(true);
  });
});
