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
});
