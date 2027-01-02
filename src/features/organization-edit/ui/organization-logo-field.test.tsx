import { fireEvent, render, screen } from '@testing-library/react';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { OrganizationLogoField } from '@/features/organization-edit/ui/organization-logo-field';

describe('조직 로고 칸', () => {
  it.each([
    ['image/gif', 1, 'PNG, JPG, WebP 형식만 올릴 수 있어요.'],
    ['image/png', 2 * 1024 * 1024 + 1, '로고는 2MB까지 올릴 수 있어요.'],
  ] as const)('%s 형식의 %i바이트 파일을 거절하고 기존 그림과 오류를 보인다', (type, size, message) => {
    const onChange = jest.fn();
    const organization = createOrganization({ logoUrl: '/old.png' });
    render(
      <OrganizationLogoField
        organization={organization}
        change={{ type: 'keep' }}
        onChange={onChange}
        disabled={false}
      />,
    );
    const input = screen.getByLabelText('로고 파일');
    const file = new File([new Uint8Array(size)], 'logo', { type });

    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('img', { name: '조직 로고' })).toHaveAttribute('src', '/old.png');
    expect(onChange).not.toHaveBeenCalled();
  });
});
