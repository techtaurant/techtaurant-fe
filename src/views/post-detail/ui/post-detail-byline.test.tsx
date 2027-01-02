import { isInaccessible, screen, within } from '@testing-library/react';

import { renderPostHeader } from '@/views/post-detail/tests/render-post-header';

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
});

afterEach(() => {
  jest.useRealTimers();
});

it('혼자 쓴 공개 글에는 저자 링크와 발행 시각, 읽는 시간이 보이고 아바타는 낭독하지 않는다', () => {
  const createdAt = '2025-12-13T00:02:00Z';
  renderPostHeader({ createdAt, readingMinutes: 9 });

  const line = screen.getByTestId('post-byline');
  const byline = within(line);
  expect(byline.getByRole('link', { name: '작성자' })).toHaveAttribute('href', '/users/author-id');
  const avatar = byline.getByRole('img', { hidden: true });
  expect(avatar).toBeVisible();
  expect(isInaccessible(avatar)).toBe(true);
  expect(line).not.toHaveTextContent(/함께 쓴 사람|비공개/);
  const time = line.querySelector('time');
  expect(time).toHaveAttribute('datetime', createdAt);
  expect(time).toHaveTextContent(/^2025년 12월 13일 09:02$/);
  expect(line).toHaveTextContent('2025년 12월 13일 09:02 · 9분 읽기');
});

it.each([1, 10])('공동 저자 %i명의 이름은 줄을 바꿔 순서대로 모두 보이고 각 프로필로 연결한다', (count) => {
  const coauthors = Array.from({ length: count }, (_, i) => ({
    id: `user-${i}`,
    name: `공동저자${i}`,
    profileImageUrl: '',
  }));
  renderPostHeader({ coauthors });

  const line = screen.getByTestId('post-byline');
  expect(line).toHaveTextContent(`함께 쓴 사람 ${coauthors.map(({ name }) => name).join(', ')}`);
  for (const { id, name } of coauthors) {
    const link = within(line).getByRole('link', { name });
    expect(link).toBeVisible();
    expect(link.closest('.truncate, .whitespace-nowrap, [class*="line-clamp-"]')).toBeNull();
    expect(link.closest('.wrap-anywhere, .break-all, .wrap-break-word, .flex-wrap')).not.toBeNull();
    expect(link).toHaveAttribute('href', `/users/${id}`);
  }
});

it('비공개 글은 읽는 시간 뒤에 비공개 표시가 있다', () => {
  renderPostHeader({ status: 'PRIVATE' });

  expect(screen.getByTestId('post-byline')).toHaveTextContent(/1분 읽기\s*비공개$/);
});
