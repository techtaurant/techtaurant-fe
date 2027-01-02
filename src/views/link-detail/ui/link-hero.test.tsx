import { render, screen } from '@testing-library/react';

import { createLinkDetail } from '@/entities/link/testing/create-link-detail';
import { LinkHero } from '@/views/link-detail/ui/link-hero';

const link = createLinkDetail({
  url: 'https://www.example.com/a',
  canonicalUrl: 'https://example.com/a',
});

it('제목과 도메인, 처음 등록한 사람의 프로필, 스킴 없는 정규 주소를 보여 준다', () => {
  render(<LinkHero link={link} />);

  expect(screen.getByRole('heading', { level: 1, name: link.title })).toBeVisible();
  expect(screen.getByText('example.com')).toBeVisible();
  expect(screen.getByTestId('link-hero')).toHaveTextContent('코틀린김님이 처음 등록');
  expect(screen.getByRole('link', { name: '코틀린김' })).toHaveAttribute('href', '/users/kotlin');
  expect(screen.getByTestId('link-canonical-url')).toHaveTextContent(/^정규 주소: example\.com\/a$/);
});

it('원문은 처음 등록한 주소로 새 탭에서 연다', () => {
  render(<LinkHero link={link} />);

  const original = screen.getByRole('link', { name: '원문 열기 (새 탭에서 열림)' });
  expect(original).toHaveAttribute('href', link.url);
  expect(original).toHaveAttribute('target', '_blank');
  expect(original).toHaveAttribute('rel', 'noopener noreferrer');
});

it('제목과 아이디가 달라도 같은 도메인은 같은 색과 첫 글자로 표시한다', () => {
  const { rerender } = render(<LinkHero link={link} />);
  const tile = () => screen.getByTestId('link-domain-tile');
  const color = tile().className.match(/bg-hue-[1-8]/)?.[0];
  expect(color).toBeDefined();
  expect(tile()).toHaveTextContent(/^E$/);
  expect(tile()).toHaveAttribute('aria-hidden', 'true');

  rerender(<LinkHero link={{ ...link, title: '다른 글', id: 'other', canonicalUrl: 'https://example.com/b' }} />);

  expect(tile().className.match(/bg-hue-[1-8]/)?.[0]).toBe(color);
  expect(tile()).toHaveTextContent(/^E$/);
});

it('등록자가 없으면 도메인 곁에 등록 문구를 붙이지 않는다', () => {
  render(<LinkHero link={createLinkDetail({ ...link, registrant: null })} />);

  expect(screen.getByText('example.com')).toBeVisible();
  expect(screen.getByTestId('link-hero')).not.toHaveTextContent('님이 처음 등록');
});

it('미리보기 실패를 안내하되 수집을 마치고 요약만 비었으면 설명 줄을 생략한다', () => {
  const { rerender } = render(<LinkHero link={{ ...link, previewStatus: 'FAILED' }} />);
  const failure = screen.getByText('제목과 설명을 가져오지 못했어요. 원문에서 확인해 주세요.');
  expect(failure).toBeVisible();

  rerender(<LinkHero link={{ ...link, previewStatus: 'COMPLETED', summary: '' }} />);

  expect(failure).not.toBeInTheDocument();
  expect(screen.getByTestId('link-hero').querySelector('p:empty')).toBeNull();
});
