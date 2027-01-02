import { render, screen, within } from '@testing-library/react';

import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { OwnerPostRow } from '@/widgets/owner-page/ui/owner-post-row';

const ORGANIZATION = { id: 'org-1', name: '운영 DB 길드' };

const getThumbnail = () => screen.getByTestId('post-thumbnail');

describe('주인 화면의 글 한 줄', () => {
  it('조직 글은 글로 가는 링크, 부제, 글쓴이와 시각과 읽는 시간을 보인다', () => {
    const post = createPostListItem({ organization: ORGANIZATION, subtitle: '워커 수를 정하는 기준' });
    render(<OwnerPostRow post={post} isAuthorShown />);

    const postLink = screen.getByRole('link', { name: `블로그 글 ${post.title}` });
    expect(postLink).toHaveAttribute('href', `/posts/${post.id}`);
    expect(screen.getByRole('article')).toHaveTextContent(
      `${post.title}워커 수를 정하는 기준김디비 · 2026-06-01 · 7분 읽기`,
    );
  });

  it('카테고리와 부제가 없으면 경로에 주인 이름만 있고 부제 줄이 없다', () => {
    const post = createPostListItem({ organization: ORGANIZATION, category: null, subtitle: null });
    render(<OwnerPostRow post={post} isAuthorShown />);

    const breadcrumb = screen.getByRole('navigation', { name: '글 주인과 카테고리' });
    expect(within(breadcrumb).getAllByRole('link')).toHaveLength(1);
    expect(within(breadcrumb).getByRole('link', { name: '운영 DB 길드' })).toHaveAttribute('href', '/orgs/org-1');
    expect(screen.getByRole('article')).toHaveTextContent(`${post.title}김디비 · 2026-06-01 · 7분 읽기`);
  });

  it('글쓴이를 보이라고 하지 않으면 메타 줄에 글쓴이 이름이 없다', () => {
    const post = createPostListItem();
    render(<OwnerPostRow post={post} />);

    expect(screen.getByRole('article')).toHaveTextContent(`${post.title}2026-06-01 · 7분 읽기`);
  });

  it('이미지가 있는 글은 썸네일에 그 이미지를 보인다', () => {
    const thumbnailUrl = 'https://example.com/post.png';
    render(<OwnerPostRow post={createPostListItem({ hasThumbnail: true, thumbnailUrl })} />);

    const imageUrl = getThumbnail().querySelector('img')?.src ?? '';
    expect(decodeURIComponent(imageUrl)).toContain(thumbnailUrl);
  });

  it('이미지가 없는 글은 기본 그림의 주소가 와도 주인 이름의 첫 글자를 보인다', () => {
    render(<OwnerPostRow post={createPostListItem({ organization: ORGANIZATION, hasThumbnail: false })} />);

    expect(getThumbnail().querySelector('img')).toBeNull();
    expect(getThumbnail()).toHaveTextContent(/^운$/);
  });

  it('비공개 글에만 비공개 배지를 보인다', () => {
    const { rerender } = render(<OwnerPostRow post={createPostListItem({ status: 'PRIVATE' })} />);
    expect(screen.getByText('비공개')).toBeInTheDocument();

    rerender(<OwnerPostRow post={createPostListItem({ status: 'PUBLISHED' })} />);
    expect(screen.queryByText('비공개')).not.toBeInTheDocument();
  });
});
