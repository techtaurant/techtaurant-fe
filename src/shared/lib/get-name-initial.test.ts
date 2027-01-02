/** @jest-environment node */
import { getNameInitial } from '@/shared/lib/get-name-initial';

describe('getNameInitial', () => {
  it.each([
    ['앞에 공백이 있는 영문 이름은 첫 글자를 대문자로 보인다', ' hana', 'H'],
    ['한글 이름은 첫 글자를 그대로 보인다', '하나', '하'],
    ['이름이 비었으면 물음표를 보인다', '', '?'],
  ])('%s', (_description, name, expectedInitial) => {
    expect(getNameInitial(name)).toBe(expectedInitial);
  });
});
