import { getCategoryAncestorPaths, splitCategoryPath } from '@/entities/category/lib/category-path';

describe('카테고리 경로 나누기', () => {
  it('단계 앞뒤 공백을 지우고 빈 단계를 버린다', () => {
    expect(splitCategoryPath(' PostgreSQL / 성능/ ')).toEqual(['PostgreSQL', '성능']);
  });

  it('첫 단계부터 자기 자신까지의 경로를 빈 단계 없이 차례로 돌려준다', () => {
    expect(getCategoryAncestorPaths('db//postgres/')).toEqual(['db', 'db/postgres']);
  });

  it('빈 경로에는 단계도 단계마다의 경로도 없다', () => {
    expect(splitCategoryPath('')).toEqual([]);
    expect(getCategoryAncestorPaths('')).toEqual([]);
  });

  it('표시 이름만 다듬고 링크의 각 단계에는 원본 공백을 남긴다', () => {
    const path = 'PostgreSQL / 성능';
    expect(splitCategoryPath(path)).toEqual(['PostgreSQL', '성능']);
    expect(getCategoryAncestorPaths(path)).toEqual(['PostgreSQL ', 'PostgreSQL / 성능']);
  });
});
