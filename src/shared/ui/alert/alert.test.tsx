import { render, screen } from '@testing-library/react';

import { Alert } from '@/shared/ui/alert';

describe('Alert', () => {
  it('그대로 그리면 경고로 읽히고, role="note"를 주면 참고로 읽힌다', () => {
    render(
      <>
        <Alert>글을 올리지 못했어요</Alert>
        <Alert role="note">조직 글은 관리자가 확인한 뒤 보여요</Alert>
      </>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('글을 올리지 못했어요');
    expect(screen.getByRole('note')).toHaveTextContent('조직 글은 관리자가 확인한 뒤 보여요');
  });
});
