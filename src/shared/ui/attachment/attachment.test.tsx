import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';

import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentTitle,
  AttachmentTrigger,
} from '@/shared/ui/attachment';

describe('Attachment', () => {
  it('이미지 빼기 버튼을 누르면 넘긴 함수가 한 번 불린다', async () => {
    const user = userEvent.setup();
    const removeImage = jest.fn();
    render(
      <Attachment>
        <AttachmentActions>
          <AttachmentAction aria-label="이미지 빼기" onClick={removeImage} />
        </AttachmentActions>
      </Attachment>,
    );

    await user.click(screen.getByRole('button', { name: '이미지 빼기' }));

    expect(removeImage).toHaveBeenCalledTimes(1);
  });

  it('카드 전체를 링크로 그리면 이름이 있는 링크 하나로 읽힌다', () => {
    render(
      <Attachment>
        <AttachmentContent>
          <AttachmentTitle>PostgreSQL 18 릴리스 노트</AttachmentTitle>
        </AttachmentContent>
        <AttachmentTrigger render={<Link href="/links/1" />} aria-label="링크 PostgreSQL 18 릴리스 노트" />
      </Attachment>,
    );

    const cardLink = screen.getByRole('link');
    expect(cardLink).toHaveAccessibleName('링크 PostgreSQL 18 릴리스 노트');
    expect(cardLink).toHaveAttribute('href', '/links/1');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
