import { createCategory } from '@/entities/category/testing/create-category';
import { getCategoryIdRedirectPath } from '@/views/user-detail/lib/get-category-id-redirect-path';

describe('옛 프로필 카테고리 주소', () => {
  const categories = [
    createCategory({ id: 'plain', path: 'java/spring' }),
    createCategory({ id: 'spaced', path: 'java / spring' }),
  ];

  it.each([
    ['plain', '/users/author?tab=posts&category=java%2Fspring'],
    ['spaced', '/users/author?tab=posts&category=java%20%2F%20spring'],
    ['missing', '/users/author'],
  ])('아이디 %s의 원본 경로를 쓰고 찾지 못하면 프로필로 보낸다', (id, expected) => {
    expect(getCategoryIdRedirectPath('author', categories, id)).toBe(expected);
  });
});
