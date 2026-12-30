import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';

import { createMessage } from '@/entities/message/testing/create-message';
import { MessageCardWithActions } from '@/features/message-interactions/ui/message-card-with-actions';
import { ReactQueryProvider } from '@/shared/api/react-query-provider';
import { toast, Toaster } from '@/shared/ui/toast';

const HANA = { id: 'hana', name: '하나', handle: 'hana.dev' };
const MINSU = { id: 'minsu', name: '민수', handle: 'minsu' };
const ROOMS = [{ id: 'db', name: 'PostgreSQL' }];
const POST = { id: 'post-1', title: '체크포인트 튜닝', contentPreview: '', coauthors: [], readingMinutes: 5 };
const MESSAGE = createMessage({ id: 'root', author: HANA, rooms: ROOMS, content: '맨 위 메시지' });
const REPLY = createMessage({ id: 'reply', kind: 'REPLY', author: MINSU, rooms: ROOMS, content: '답글' });

const getRows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-slot="message"]')];
const getActionNames = (row: HTMLElement) => {
  const actions = row.querySelectorAll('[data-slot="message-footer"] :is(a, button)');
  return [...actions].map((action) => action.getAttribute('aria-label'));
};

const renderCard = (card: ReactElement) => render(card, { wrapper: ReactQueryProvider });

describe('MessageCardWithActions', () => {
  beforeEach(() => {
    // "더 보기"가 로그인한 사람을 묻는다. 여기서는 답을 기다리는 채로 둔다.
    global.fetch = () => new Promise(() => {});
  });

  it('맨 위 메시지와 답글의 "답글 달기"는 누구의 어떤 글에 답하는지 각각 넘긴다', () => {
    const onReply = jest.fn();
    const { container } = renderCard(<MessageCardWithActions message={MESSAGE} replies={[REPLY]} onReply={onReply} />);

    const [messageRow, replyRow] = getRows(container);
    fireEvent.click(within(messageRow).getByRole('button', { name: '답글 달기' }));
    fireEvent.click(within(replyRow).getByRole('button', { name: '답글 달기' }));

    expect(onReply.mock.calls).toEqual([
      [{ messageId: 'root', authorName: '하나', content: '맨 위 메시지' }],
      [{ messageId: 'reply', authorName: '민수', content: '답글' }],
    ]);
  });

  it('답글을 받을 곳이 없는 화면의 "답글 달기"는 각각 그 메시지가 보이는 주소로 가는 링크다', () => {
    const { container } = renderCard(<MessageCardWithActions message={MESSAGE} replies={[REPLY]} />);

    const [messageRow, replyRow] = getRows(container);
    expect(within(messageRow).getByRole('link', { name: '답글 달기' })).toHaveAttribute('href', '/rooms/db?focus=root');
    expect(within(replyRow).getByRole('link', { name: '답글 달기' })).toHaveAttribute('href', '/rooms/db?focus=reply');
  });

  it('방이 없는 글의 답글도 "답글 달기"를 누르면 그 글로 간다', () => {
    const postMessage = createMessage({ ...MESSAGE, kind: 'POST', rooms: [], post: POST });
    const reply = createMessage({ ...REPLY, rooms: [] });
    const { container } = renderCard(<MessageCardWithActions message={postMessage} replies={[reply]} />);

    const [, replyRow] = getRows(container);
    expect(within(replyRow).getByRole('link', { name: '답글 달기' })).toHaveAttribute('href', '/posts/post-1');
  });

  it('맨 위 메시지에는 "답글 달기", "공유"가 차례로 있고 답글에는 "공유"가 없다', () => {
    const { container } = renderCard(
      <MessageCardWithActions message={MESSAGE} replies={[REPLY]} onReply={jest.fn()} />,
    );

    // 버튼이 늘면 이 목록에 제자리로 더한다. 정하지 않은 버튼이 끼어들거나 순서가 바뀌면 실패해야 한다.
    expect(getRows(container).map(getActionNames)).toEqual([['답글 달기', '공유'], ['답글 달기']]);
  });

  it('맨 위 메시지와 답글에 각각 "더 보기"가 있다', () => {
    const { container } = renderCard(<MessageCardWithActions message={MESSAGE} replies={[REPLY]} />);

    const moreButtons = getRows(container).map((row) => within(row).getAllByRole('button', { name: '더 보기' }));
    expect(moreButtons.map(({ length }) => length)).toEqual([1, 1]);
  });

  it('차단한 사람의 답글에는 "답글 달기"와 "더 보기"가 없다', () => {
    const bannedReply = createMessage({ ...REPLY, content: '', isBanned: true });
    const { container } = renderCard(
      <MessageCardWithActions message={MESSAGE} replies={[bannedReply]} onReply={jest.fn()} />,
    );

    const [messageRow, bannedRow] = getRows(container);
    expect(within(messageRow).getByRole('button', { name: '답글 달기' })).toBeInTheDocument();
    expect(within(messageRow).getByRole('button', { name: '더 보기' })).toBeInTheDocument();
    expect(within(bannedRow).queryByRole('button')).not.toBeInTheDocument();
  });

  describe('공유', () => {
    const { clipboard } = navigator;

    beforeEach(() => {
      // 토스트가 화면의 움직임 설정을 묻는데 jsdom에는 없다.
      window.matchMedia = jest
        .fn()
        .mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });
    });

    afterEach(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
      act(() => void toast.dismiss());
    });

    const shareMessage = (writeText: jest.Mock) => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      renderCard(
        <>
          <MessageCardWithActions message={MESSAGE} />
          <Toaster />
        </>,
      );
      fireEvent.click(screen.getByRole('button', { name: '공유' }));
    };

    it('누르면 사이트 주소까지 붙은 메시지 주소를 복사하고 알린다', async () => {
      const writeText = jest.fn().mockResolvedValue(undefined);

      shareMessage(writeText);

      expect(await screen.findByText('메시지 링크를 복사했어요')).toBeInTheDocument();
      expect(writeText.mock.calls).toEqual([[`${window.location.origin}/rooms/db?focus=root`]]);
    });

    it('브라우저가 복사를 막으면 주소창에서 복사하라고 알린다', async () => {
      shareMessage(jest.fn().mockRejectedValue(new Error('NotAllowedError')));

      expect(await screen.findByText('링크를 복사하지 못했어요. 주소창에서 직접 복사해 주세요')).toBeInTheDocument();
      expect(screen.queryByText('메시지 링크를 복사했어요')).not.toBeInTheDocument();
    });
  });
});
