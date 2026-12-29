import { fireEvent, render, screen, within } from '@testing-library/react';

import { createMessage } from '@/entities/message/testing/create-message';
import { MessageCardWithActions } from '@/features/message-interactions/ui/message-card-with-actions';

const HANA = { id: 'hana', name: '하나', handle: 'hana.dev' };
const MINSU = { id: 'minsu', name: '민수', handle: 'minsu' };
const MESSAGE = createMessage({ id: 'root', author: HANA, content: '맨 위 메시지' });
const REPLY = createMessage({ id: 'reply', kind: 'REPLY', author: MINSU, content: '답글' });

const getRows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-slot="message"]')];

describe('MessageCardWithActions', () => {
  it('맨 위 메시지와 답글의 "답글 달기"는 누구의 어떤 글에 답하는지 각각 넘긴다', () => {
    const onReply = jest.fn();
    const { container } = render(<MessageCardWithActions message={MESSAGE} replies={[REPLY]} onReply={onReply} />);

    const [messageRow, replyRow] = getRows(container);
    fireEvent.click(within(messageRow).getByRole('button', { name: '답글 달기' }));
    fireEvent.click(within(replyRow).getByRole('button', { name: '답글 달기' }));

    expect(onReply.mock.calls).toEqual([
      [{ messageId: 'root', authorName: '하나', content: '맨 위 메시지' }],
      [{ messageId: 'reply', authorName: '민수', content: '답글' }],
    ]);
  });

  it('답글을 받을 곳이 없는 화면에는 "답글 달기"가 없다', () => {
    render(<MessageCardWithActions message={MESSAGE} replies={[REPLY]} />);

    expect(screen.getByText('맨 위 메시지')).toBeInTheDocument();
    expect(screen.getByText('답글')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '답글 달기' })).not.toBeInTheDocument();
  });

  it('차단한 사람의 답글에는 "답글 달기"가 없다', () => {
    const bannedReply = createMessage({ ...REPLY, content: '', isBanned: true });
    const { container } = render(
      <MessageCardWithActions message={MESSAGE} replies={[bannedReply]} onReply={jest.fn()} />,
    );

    const [messageRow, bannedRow] = getRows(container);
    expect(within(messageRow).getByRole('button', { name: '답글 달기' })).toBeInTheDocument();
    expect(within(bannedRow).queryByRole('button')).not.toBeInTheDocument();
  });
});
