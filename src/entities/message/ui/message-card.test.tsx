import { render, screen, within } from '@testing-library/react';

import { createMessage } from '@/entities/message/testing/create-message';
import { MessageCard } from '@/entities/message/ui/message-card';
import { MessageRow } from '@/entities/message/ui/message-row';

const NOW_IN_KOREA = new Date('2026-12-25T14:00:00+09:00');

const HANA = {
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c70',
  name: '하나',
  handle: 'hana.dev',
  profileImageUrl: null,
};
const DBMIN_MENTION = { userId: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c71', handle: 'dbmin' };
const HANA_MENTION = { userId: HANA.id, handle: 'hana.dev' };
const MCP_ROOM = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c81', name: 'MCP' };
const POSTGRESQL_ROOM = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c82', name: 'PostgreSQL' };

const getRows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-slot="message"]')];

describe('MessageCard', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW_IN_KOREA });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('누가, 어느 방에, 언제, 무엇을 썼는지 카드 하나에 보인다', () => {
    const createdAt = '2026-12-25T02:10:00Z';
    render(
      <MessageCard
        message={createMessage({ author: HANA, rooms: [MCP_ROOM], content: '도구를 붙였어요', createdAt })}
      />,
    );

    const card = within(screen.getByRole('article'));
    expect(card.getByRole('link', { name: '하나' })).toHaveAttribute('href', `/users/${HANA.id}`);
    expect(card.getByRole('link', { name: '#MCP' })).toHaveAttribute('href', `/rooms/${MCP_ROOM.id}`);
    expect(card.getByText('11:10')).toHaveAttribute('datetime', createdAt);
    expect(card.getByText('도구를 붙였어요')).toBeInTheDocument();
  });

  it('이어 쓴 문단은 같은 이름의 행으로 이어지고 몇 번째 문단인지 보인다', () => {
    const { container } = render(
      <MessageCard
        message={createMessage({ author: HANA, content: '첫 문단', continuedContents: ['둘째 문단', '셋째 문단'] })}
      />,
    );

    const rows = getRows(container);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByRole('link', { name: '하나' })).toBeInTheDocument();
    expect(within(rows[0]).getByText('첫 문단')).toBeInTheDocument();
    for (const [row, position, paragraph] of [
      [rows[1], '2/3', '둘째 문단'],
      [rows[2], '3/3', '셋째 문단'],
    ] as const) {
      expect(within(row).getByText('하나')).toBeInTheDocument();
      expect(within(row).queryByRole('link')).not.toBeInTheDocument();
      expect(within(row).getByText(position)).toBeInTheDocument();
      expect(within(row).getByText(paragraph)).toBeInTheDocument();
    }
  });

  it('세로선은 다음 문단이 있는 행에만 있다', () => {
    const { container, rerender } = render(<MessageCard message={createMessage({ continuedContents: [] })} />);

    expect(screen.queryAllByTestId('message-thread-line')).toHaveLength(0);

    rerender(<MessageCard message={createMessage({ continuedContents: ['둘째 문단', '셋째 문단'] })} />);

    expect(screen.getAllByTestId('message-thread-line')).toHaveLength(2);
    const lastRow = getRows(container)[2];
    expect(within(lastRow).queryByTestId('message-thread-line')).not.toBeInTheDocument();
  });

  it('방이 여럿이면 첫 방과 나머지 수만 보이고, 방이 없으면 이름과 시각만 보인다', () => {
    const createdAt = '2026-12-25T02:10:00Z';
    const { rerender } = render(
      <MessageCard message={createMessage({ author: HANA, rooms: [POSTGRESQL_ROOM, MCP_ROOM], createdAt })} />,
    );

    expect(screen.getByRole('link', { name: '#PostgreSQL' })).toBeInTheDocument();
    expect(screen.getByText('외 1개 방')).toBeInTheDocument();
    expect(screen.queryByText(/MCP/)).not.toBeInTheDocument();

    rerender(<MessageCard message={createMessage({ author: HANA, rooms: [], createdAt })} />);

    expect(screen.getAllByRole('link')).toEqual([screen.getByRole('link', { name: '하나' })]);
    expect(screen.getByText('11:10')).toBeInTheDocument();
    expect(screen.queryByText(/#|개 방/)).not.toBeInTheDocument();
  });

  it('사진이 없는 사람은 이름 첫 글자로, 있는 사람은 사진으로 보이고, 화면 낭독기는 이름만 읽는다', () => {
    const photoUrl = 'https://cdn.example/hana.png';
    const { container, rerender } = render(
      <MessageCard message={createMessage({ author: { ...HANA, profileImageUrl: null } })} />,
    );

    const initial = screen.getByText('하');
    expect(initial.closest('[aria-hidden="true"]')).toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();

    rerender(<MessageCard message={createMessage({ author: { ...HANA, profileImageUrl: photoUrl } })} />);

    const photo = container.querySelector('img');
    expect(decodeURIComponent(photo?.getAttribute('src') ?? '')).toContain(photoUrl);
    expect(photo?.closest('[aria-hidden="true"]')).toBeInTheDocument();
  });

  it('본문의 @아이디는 실제로 있는 사람만 프로필 링크가 되고, 없는 사람은 글자 그대로 남는다', () => {
    render(<MessageCard message={createMessage({ content: '@dbmin 님과 @nobody 님', mentions: [DBMIN_MENTION] })} />);

    const card = screen.getByRole('article');
    expect(card).toHaveTextContent('@dbmin 님과 @nobody 님');
    expect(within(card).getByRole('link', { name: '@dbmin' })).toHaveAttribute(
      'href',
      `/users/${DBMIN_MENTION.userId}`,
    );
    expect(within(card).queryByRole('link', { name: /nobody/ })).not.toBeInTheDocument();
  });

  it('대문자로 쓴 @아이디도 쓴 글자 그대로 링크가 되고, 문장 끝의 마침표는 링크 밖에 있다', () => {
    render(<MessageCard message={createMessage({ content: '자세한 건 @Hana.dev.', mentions: [HANA_MENTION] })} />);

    const card = screen.getByRole('article');
    expect(card).toHaveTextContent('자세한 건 @Hana.dev.');
    expect(within(card).getByRole('link', { name: '@Hana.dev' })).toHaveAttribute('href', `/users/${HANA.id}`);
  });

  it('본문의 외부 주소는 새 탭으로 여는 링크가 되고, 주소 뒤의 괄호와 쉼표와 마침표는 링크 밖에 있다', () => {
    const content = '문서(https://example.com/a?b=1&c=2), 원문 http://example.org/d.';
    render(<MessageCard message={createMessage({ content })} />);

    const card = screen.getByRole('article');
    expect(card).toHaveTextContent(content);
    for (const url of ['https://example.com/a?b=1&c=2', 'http://example.org/d']) {
      const link = within(card).getByRole('link', { name: url });
      expect(link).toHaveAttribute('href', url);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('이어 쓴 문단의 @아이디와 외부 주소도 링크가 된다', () => {
    const continuedContents = ['@dbmin 님이 https://example.com 을 알려 줬어요'];
    render(
      <MessageCard message={createMessage({ content: '첫 문단', continuedContents, mentions: [DBMIN_MENTION] })} />,
    );

    expect(screen.getByRole('link', { name: '@dbmin' })).toHaveAttribute('href', `/users/${DBMIN_MENTION.userId}`);
    expect(screen.getByRole('link', { name: 'https://example.com' })).toHaveAttribute('href', 'https://example.com');
  });

  it('본문에 쓴 HTML은 해석하지 않고 쓴 글자 그대로 보인다', () => {
    const content = '<b>굵게</b><img src="x" alt="그림">';
    const { container } = render(<MessageCard message={createMessage({ author: HANA, content })} />);

    expect(screen.getByText(content)).toBeInTheDocument();
    expect(container.querySelector('b, img')).not.toBeInTheDocument();
  });

  it('본문이 빈 메시지는 머리 줄만 있고 빈 본문 자리를 남기지 않는다', () => {
    const { container } = render(<MessageCard message={createMessage({ author: HANA, content: '' })} />);

    expect(screen.getByRole('link', { name: '하나' })).toBeInTheDocument();
    expect(container.querySelector('[data-slot="message-content"]')?.children).toHaveLength(1);
  });

  it('renderRow로 끼운 버튼 줄과 더보기가 카드에 보이고, 아래로 더 이어지는 행이면 마지막 문단에도 세로선이 있다', () => {
    const { container } = render(
      <MessageCard
        message={createMessage({ continuedContents: ['둘째 문단'] })}
        renderRow={(row) => (
          <MessageRow
            {...row}
            hasThreadLine
            actions={<button type="button">추천</button>}
            moreMenu={<button type="button">더 보기</button>}
          />
        )}
      />,
    );

    expect(screen.getByRole('button', { name: '추천' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '더 보기' })).toBeInTheDocument();
    expect(screen.getAllByTestId('message-thread-line')).toHaveLength(2);
    const lastRow = getRows(container)[1];
    expect(within(lastRow).getByTestId('message-thread-line')).toBeInTheDocument();
  });
});
