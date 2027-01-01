import { findCategoryByPath } from '@/entities/category/lib/find-category-by-path';
import { createCategory } from '@/entities/category/testing/create-category';

describe('경로로 카테고리 찾기', () => {
  it('단계 앞뒤의 공백이 달라도 같은 경로로 본다', () => {
    const spring = createCategory({ id: 'spring', path: 'java / spring' });
    const categories = [createCategory({ id: 'java', path: 'java' }), spring];

    expect(findCategoryByPath(categories, 'java/spring')).toEqual(spring);
    expect(findCategoryByPath(categories, ' java /spring')).toEqual(spring);
  });

  it('앞부분만 같은 경로나 아래 단계가 빠진 경로로는 찾지 않는다', () => {
    const categories = [createCategory({ path: 'java' }), createCategory({ path: 'kotlin/ktor' })];

    expect(findCategoryByPath(categories, 'java2')).toBeUndefined();
    expect(findCategoryByPath(categories, 'kotlin')).toBeUndefined();
  });

  it('공백을 뺀 경로가 같아도 원본이 일치해야 고르고, 여러 후보 중 임의로 고르지 않는다', () => {
    const first = createCategory({ id: 'a', path: 'java/spring' });
    const second = createCategory({ id: 'b', path: 'java / spring' });
    expect(findCategoryByPath([first, second], second.path)).toEqual(second);
    expect(findCategoryByPath([second, first], first.path)).toEqual(first);
    expect(findCategoryByPath([first, second], 'java/ spring')).toBeUndefined();
  });
});
