import { render, screen } from '@testing-library/react';

import { OwnerHeader } from '@/widgets/owner-page/ui/owner-header';

const renderHeader = (imageUrl: string | null) =>
  render(
    <OwnerHeader
      name="운영 DB 길드"
      caption="조직 블로그"
      avatar={{ id: '01a2bde1-eca1-7b2e-90d1-22150c7d3917', name: '운영 DB 길드', imageUrl }}
    >
      <p>소개</p>
    </OwnerHeader>,
  );

describe('주인 화면의 머리', () => {
  it('이미지 주소가 있으면 아바타에 이미지를 보인다', () => {
    const { container } = renderHeader('https://cdn.example.com/organizations/logo.png');

    expect(container.querySelector('img')).toBeInTheDocument();
  });

  it('이미지 주소가 없으면 이미지 대신 이름의 첫 글자를 보인다', () => {
    const { container } = renderHeader(null);

    expect(screen.getByText('운')).toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });
});
