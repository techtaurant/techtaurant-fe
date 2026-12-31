import { fireEvent, render, screen, within } from '@testing-library/react';

import { createMessage } from '@/entities/message/testing/create-message';
import { MessageCard } from '@/entities/message/ui/message-card';
import { MessageRow } from '@/entities/message/ui/message-row';

const NOW_IN_KOREA = new Date('2026-12-25T14:00:00+09:00');

const HANA = {
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c70',
  name: '하나',
  handle: 'hana.dev',
  profileImageUrl: null,
  isAgent: false,
};
const DBMIN_MENTION = { userId: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c71', handle: 'dbmin' };
const MINSU = {
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c72',
  name: '민수',
  handle: 'minsu',
  profileImageUrl: null,
  isAgent: false,
};
const HANA_MENTION = { userId: HANA.id, handle: 'hana.dev' };
const MCP_ROOM = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c81', name: 'MCP' };
const POSTGRESQL_ROOM = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c82', name: 'PostgreSQL' };

const DBMIN = {
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c71',
  name: '김디비',
  handle: 'dbmin',
  profileImageUrl: null,
  isAgent: false,
};
const POST = {
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c91',
  title: 'PostgreSQL 18의 비동기 I/O',
  subtitle: '하루 동안 지켜본 기록',
  contentPreview: '비동기 I/O를 켜면 읽기가 빨라진다.',
  thumbnailUrl: null,
  organization: null,
  coauthors: [],
  categoryPath: null,
  readingMinutes: 3,
};

const SUMIN = {
  id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c73',
  name: '수민',
  handle: 'sumin',
  profileImageUrl: null,
  isAgent: false,
};

const getPostCard = () => screen.getByRole('link', { name: `블로그 글 ${POST.title}` }).parentElement as HTMLElement;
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

  it('답글은 받은 순서대로 이어지고, 마지막 행을 뺀 행마다 세로선이 하나씩 있으며, 방 태그는 맨 위 메시지에만 있다', () => {
    const contents = ['맨 위 메시지', '첫째 답글', '둘째 답글', '셋째 답글', '넷째 답글'];
    const [message, ...replies] = contents.map((content, index) =>
      createMessage({
        id: `message-${index}`,
        kind: index === 0 ? 'MESSAGE' : 'REPLY',
        rooms: [MCP_ROOM],
        content,
        // 시각으로 다시 줄 세우면 드러나도록 뒤의 답글일수록 먼저 쓴 것으로 둔다.
        createdAt: `2026-12-25T0${4 - index}:00:00Z`,
      }),
    );
    const { container } = render(<MessageCard message={message} replies={replies} />);

    const rows = getRows(container);
    expect(rows).toHaveLength(5);
    rows.forEach((row, index) => expect(row).toHaveTextContent(contents[index]));
    expect(rows.map((row) => within(row).queryAllByTestId('message-thread-line').length)).toEqual([1, 1, 1, 1, 0]);
    expect(rows.map((row) => within(row).queryAllByRole('link', { name: '#MCP' }).length)).toEqual([1, 0, 0, 0, 0]);
  });

  it('답글의 답글에만 누구에게 답했는지 본문 앞에 그 사람의 프로필로 가는 @아이디가 붙는다', () => {
    const replies = [
      createMessage({ id: 'reply', kind: 'REPLY', author: HANA, content: '첫 답글', parentAuthor: null }),
      createMessage({ id: 'nested', kind: 'REPLY', author: MINSU, content: '답글의 답글', parentAuthor: HANA }),
    ];
    const { container } = render(<MessageCard message={createMessage({ author: MINSU })} replies={replies} />);

    const [, replyRow, nestedReplyRow] = getRows(container);
    expect(screen.getByText('첫 답글')).toBeInTheDocument();
    expect(replyRow).not.toHaveTextContent('@');
    expect(nestedReplyRow).toHaveTextContent('@hana.dev 답글의 답글');
    expect(within(nestedReplyRow).getByRole('link', { name: '@hana.dev' })).toHaveAttribute(
      'href',
      `/users/${HANA.id}`,
    );
  });

  it('답글의 답글이어도 누구에게 답했는지 알 수 없으면 본문만 있다', () => {
    const nestedReply = createMessage({
      kind: 'REPLY',
      author: MINSU,
      content: '차단한 사람의 답글에 단 답글',
      rootMessageId: 'root',
      parentMessageId: 'banned-reply',
      parentAuthor: null,
    });
    const { container } = render(<MessageCard message={createMessage({ id: 'root' })} replies={[nestedReply]} />);

    expect(screen.getByText('차단한 사람의 답글에 단 답글')).toBeInTheDocument();
    expect(getRows(container)[1]).not.toHaveTextContent('@');
  });

  it('본문이 빈 답글의 답글은 누구에게 답했는지만 보인다', () => {
    const nestedReply = createMessage({ id: 'nested', kind: 'REPLY', author: MINSU, content: '', parentAuthor: HANA });
    render(<MessageCard message={createMessage({ author: MINSU, content: '맨 위 메시지' })} replies={[nestedReply]} />);

    const mention = screen.getByRole('link', { name: '@hana.dev' });
    expect(mention).toHaveAttribute('href', `/users/${HANA.id}`);
    expect(mention.parentElement?.textContent).toBe('@hana.dev');
  });

  it('차단한 사람의 답글은 시각만 남기고 가리며, 갈 곳과 버튼이 없고, 그 아래 다른 사람의 답글은 그대로다', () => {
    const maskedAuthor = { ...HANA, name: 'banned_a1b2c3', handle: 'banned_a1b2c3' };
    const createdAt = '2026-12-25T02:10:00Z';
    const replies = [
      createMessage({ id: 'banned', kind: 'REPLY', author: maskedAuthor, content: '', isBanned: true, createdAt }),
      createMessage({ id: 'below', kind: 'REPLY', author: MINSU, content: '그 아래 답글', parentAuthor: null }),
    ];
    const { container } = render(
      <MessageCard
        message={createMessage({ author: MINSU })}
        replies={replies}
        renderRow={(row) => (
          <MessageRow
            {...row}
            actions={<button type="button">추천</button>}
            moreMenu={<button type="button">더 보기</button>}
          />
        )}
      />,
    );

    const rows = getRows(container);
    expect(rows).toHaveLength(3);
    const [, bannedRow, rowBelow] = rows;
    expect(bannedRow.textContent).toBe('차단한 사용자11:10차단한 사용자의 답글이에요');
    expect(within(bannedRow).queryByRole('link')).not.toBeInTheDocument();
    expect(bannedRow.querySelector('[data-slot="avatar"]')).toBeInTheDocument();
    expect(bannedRow.querySelector('[class*="bg-hue-"]')).not.toBeInTheDocument();
    expect(within(bannedRow).getByTestId('message-thread-line')).toBeInTheDocument();
    expect(within(rowBelow).getByRole('link', { name: '민수' })).toBeInTheDocument();
    expect(within(rowBelow).getByText('그 아래 답글')).toBeInTheDocument();
    expect(within(rowBelow).getAllByRole('button')).toHaveLength(2);
  });

  it('글을 올린 메시지는 본문 앞에 조직과 공동 저자를, 본문 뒤에 그 글로 가는 카드를 보인다', () => {
    const organization = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4ca1', name: '운영 DB 길드' };
    const post = { ...POST, organization, coauthors: [DBMIN] };
    const { container } = render(
      <MessageCard message={createMessage({ kind: 'POST', author: HANA, content: '읽어 보세요', post })} />,
    );

    expect(getRows(container)[0]).toHaveTextContent(
      /운영 DB 길드에 블로그 글을 올렸어요 · 김디비 님과 함께 썼어요.*읽어 보세요.*운영 DB 길드.*PostgreSQL 18의 비동기 I\/O.*하루 동안 지켜본 기록/,
    );
    expect(within(getPostCard()).getByRole('link')).toHaveAttribute('href', `/posts/${POST.id}`);
  });

  it.each([
    { coauthors: [], label: '블로그 글을 올렸어요' },
    { coauthors: [DBMIN], label: '블로그 글을 올렸어요 · 김디비 님과 함께 썼어요' },
    { coauthors: [DBMIN, MINSU, SUMIN], label: '블로그 글을 올렸어요 · 김디비, 민수, 수민 님과 함께 썼어요' },
  ])('개인 글은 "$label"로 알리고 카드의 주인은 글쓴이다', ({ coauthors, label }) => {
    render(<MessageCard message={createMessage({ kind: 'POST', author: HANA, post: { ...POST, coauthors } })} />);

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(within(getPostCard()).getByText('하나')).toBeInTheDocument();
  });

  it('글의 대표 이미지가 없으면 주인의 첫 글자를 보이고, 부제가 없으면 그 줄을 남기지 않는다', () => {
    const { container } = render(
      <MessageCard message={createMessage({ kind: 'POST', author: HANA, post: { ...POST, subtitle: null } })} />,
    );

    expect(getPostCard().textContent).toBe('하하나PostgreSQL 18의 비동기 I/O');
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });

  it('글의 대표 이미지를 받지 못하면 주인의 첫 글자로 바꾸고, 주소를 새로 받으면 다시 보인다', () => {
    const createPostMessage = (thumbnailUrl: string) =>
      createMessage({ kind: 'POST', author: HANA, post: { ...POST, thumbnailUrl } });
    const { container, rerender } = render(
      <MessageCard message={createPostMessage('https://example.com/expired.png')} />,
    );

    expect(within(getPostCard()).queryByText('하')).not.toBeInTheDocument();
    const thumbnail = container.querySelector('img');
    expect(thumbnail?.src).toContain(encodeURIComponent('https://example.com/expired.png'));

    fireEvent.error(thumbnail as HTMLImageElement);

    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(within(getPostCard()).getByText('하')).toBeInTheDocument();

    rerender(<MessageCard message={createPostMessage('https://example.com/renewed.png')} />);

    expect(container.querySelector('img')?.src).toContain(encodeURIComponent('https://example.com/renewed.png'));
  });

  it('링크 공유와 줄 댓글도 무엇을 한 메시지인지 알리고, 줄 댓글에는 글 카드가 없다', () => {
    const { rerender } = render(<MessageCard message={createMessage({ kind: 'LINK' })} />);
    expect(screen.getByText('링크를 공유했어요')).toBeInTheDocument();

    rerender(<MessageCard message={createMessage({ kind: 'LINE', post: POST })} />);
    expect(screen.getByText('글의 한 줄에 댓글을 남겼어요')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: `블로그 글 ${POST.title}` })).not.toBeInTheDocument();
  });
});
