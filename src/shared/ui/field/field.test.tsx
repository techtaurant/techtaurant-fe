import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Field, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';

describe('Field', () => {
  it('이름표를 누르면 이어진 입력칸에 바로 쓸 수 있다', async () => {
    const user = userEvent.setup();
    render(
      <Field>
        <FieldLabel htmlFor="token-name">이름</FieldLabel>
        <Input id="token-name" />
      </Field>,
    );

    await user.click(screen.getByText('이름'));

    expect(screen.getByRole('textbox', { name: '이름' })).toHaveFocus();
  });
});

describe('FieldError', () => {
  it('오류 문구가 있으면 경고로 읽히고, 없으면 아무것도 그리지 않는다', () => {
    const { container, rerender } = render(<FieldError>토큰 이름을 써 주세요.</FieldError>);

    expect(screen.getByRole('alert')).toHaveTextContent('토큰 이름을 써 주세요.');

    rerender(<FieldError />);

    expect(container).toBeEmptyDOMElement();
  });
});
