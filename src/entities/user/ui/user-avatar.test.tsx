import { fireEvent, render, screen } from '@testing-library/react';

import { UserAvatar } from '@/entities/user/ui/user-avatar';

const USER_ID = '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c70';

const getPhoto = (container: HTMLElement) => container.querySelector('img');

const getHueClasses = (container: HTMLElement) =>
  [...container.querySelectorAll('*')]
    .flatMap((element) => [...element.classList])
    .filter((className) => className.startsWith('bg-hue-'));

describe('UserAvatar', () => {
  it('사진을 받지 못하면 사진 대신 첫 글자를 보이고, 화면 낭독기는 늘 이름이 있는 그림 하나로 읽는다', () => {
    const { container } = render(<UserAvatar name="하나" profileImageUrl="https://example.com/hana.png" />);
    const photo = getPhoto(container);

    expect(photo).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toEqual([screen.getByRole('img', { name: '하나' })]);

    fireEvent.error(photo!);

    expect(getPhoto(container)).not.toBeInTheDocument();
    expect(screen.getByText('하')).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toEqual([screen.getByRole('img', { name: '하나' })]);
  });

  it('사진이 없는 사람은 첫 글자와 자기 색으로 보이고, id를 모르면 색 없이 첫 글자만 보인다', () => {
    const { container, rerender } = render(<UserAvatar name="하나" profileImageUrl={null} userId={USER_ID} />);

    expect(screen.getByText('하')).toBeInTheDocument();
    expect(getHueClasses(container)).toEqual(['bg-hue-3']);

    rerender(<UserAvatar name="하나" profileImageUrl={null} />);

    expect(screen.getByText('하')).toBeInTheDocument();
    expect(getHueClasses(container)).toEqual([]);
  });

  it('서버가 준 기본 그림 주소는 사진이 없는 것으로 보고 첫 글자를 보인다', () => {
    const { container } = render(
      <UserAvatar name="하나" profileImageUrl="https://api.example.com/static/images/user-thumbnail.png" />,
    );

    expect(getPhoto(container)).not.toBeInTheDocument();
    expect(screen.getByText('하')).toBeInTheDocument();
  });
});
