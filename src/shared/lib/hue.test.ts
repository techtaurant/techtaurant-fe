/** @jest-environment node */
import { getHueNumber } from '@/shared/lib/hue';

describe('getHueNumber', () => {
  it('같은 도메인은 늘 같은 색 번호를 받는다', () => {
    const hueNumbers = ['github.com', 'react.dev', 'github.com'].map(getHueNumber);

    expect(hueNumbers).toEqual([1, 5, 1]);
  });

  it('글자 코드가 이어지는 여덟 값은 1부터 8까지의 색 번호를 하나씩 받는다', () => {
    const hueNumbers = ['h', 'i', 'j', 'k', 'l', 'm', 'n', 'o'].map(getHueNumber);

    expect(hueNumbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
