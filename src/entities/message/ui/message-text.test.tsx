import { render, screen } from '@testing-library/react';

import { MessageText } from '@/entities/message/ui/message-text';
import type { MessageMentionResponse } from '@/shared/api/generated';

const HANA_MENTION = { userId: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c70', handle: 'hana' };
const KIM_MENTION = { userId: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c71', handle: 'kim' };

const renderMessageText = (text: string, mentions: MessageMentionResponse[] = []) => {
  const { container } = render(<MessageText text={text} mentions={mentions} />);
  const links = screen.queryAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]);

  return { links, shownText: container.textContent };
};

describe('본문의 주소와 @아이디', () => {
  it('도메인에 붙여 쓴 조사는 링크 밖에 글자로 남고, 링크는 조사를 뺀 주소로 간다', () => {
    const text = 'https://example.com을 읽었어요';
    const { links, shownText } = renderMessageText(text);

    expect(links).toEqual([['https://example.com', 'https://example.com']]);
    expect(shownText).toBe(text);
  });

  it('괄호로 끝나는 주소는 마지막 괄호까지 링크가 된다', () => {
    const text = 'https://example.com/Foo_(bar)';
    const { links, shownText } = renderMessageText(text);

    expect(links).toEqual([[text, text]]);
    expect(shownText).toBe(text);
  });

  it('괄호로 감싼 주소 바로 뒤의 @아이디는 프로필 링크가 된다', () => {
    const text = '(https://example.com/a)@hana님';
    const { links, shownText } = renderMessageText(text, [HANA_MENTION]);

    expect(links).toEqual([
      ['https://example.com/a', 'https://example.com/a'],
      ['@hana', `/users/${HANA_MENTION.userId}`],
    ]);
    expect(shownText).toBe(text);
  });

  it('도메인에 붙인 조사 뒤에 띄어 쓴 @아이디는 프로필 링크가 된다', () => {
    const text = 'https://example.com을 @hana님';
    const { links, shownText } = renderMessageText(text, [HANA_MENTION]);

    expect(links).toEqual([
      ['https://example.com', 'https://example.com'],
      ['@hana', `/users/${HANA_MENTION.userId}`],
    ]);
    expect(shownText).toBe(text);
  });

  it.each([
    'https://example.com을@hana님',
    'https://example.com@hana',
    'https:///example.com@hana',
    'https://example.com%2eevil.com',
  ])('적힌 도메인과 다른 곳을 여는 주소는 저장된 멘션이 있어도 링크 없이 글자로 남는다 (%s)', (text) => {
    const { links, shownText } = renderMessageText(text, [HANA_MENTION]);

    expect(links).toEqual([]);
    expect(shownText).toBe(text);
  });

  it('주소 뒤에서 찾은 @아이디라도 저장된 멘션이 없으면 글자로 남는다', () => {
    const text = '(https://example.com/a)@nobody님';
    const { links, shownText } = renderMessageText(text, [HANA_MENTION]);

    expect(links).toEqual([['https://example.com/a', 'https://example.com/a']]);
    expect(shownText).toBe(text);
  });

  it('영문처럼 보이는 다른 글자로 쓴 아이디는 비슷한 이름의 사람에게 이어지지 않는다', () => {
    const text = '@\u212aim';
    const { links, shownText } = renderMessageText(text, [KIM_MENTION]);

    expect(links).toEqual([]);
    expect(shownText).toBe(text);
  });
});
