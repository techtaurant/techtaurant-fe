import { render, screen, within } from '@testing-library/react';

import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/shared/ui/message-scroller';

const MESSAGES = [
  { id: 'message-1', body: '18 버전으로 올려 보신 분 있나요?' },
  { id: 'message-2', body: '지난주에 올렸는데 아직 문제없어요.' },
  { id: 'message-3', body: '저도 이번 주에 올려 볼게요.' },
];

describe('MessageScroller', () => {
  it('대화 영역은 넘긴 이름으로 읽히고, 메시지 셋이 순서대로 있으며, 맨 아래로 가는 버튼을 한국어로 읽는다', () => {
    render(
      <MessageScrollerProvider>
        <MessageScroller>
          <MessageScrollerViewport aria-label="#PostgreSQL 대화">
            <MessageScrollerContent>
              {MESSAGES.map(({ id, body }) => (
                <MessageScrollerItem key={id} messageId={id}>
                  <p>{body}</p>
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>,
    );

    const conversation = screen.getByRole('region', { name: '#PostgreSQL 대화' });
    const messages = within(within(conversation).getByRole('log')).getAllByRole('paragraph');
    expect(messages.map(({ textContent }) => textContent)).toEqual(MESSAGES.map(({ body }) => body));
    expect(screen.getByRole('button')).toHaveAccessibleName('맨 아래로 가기');
  });
});
