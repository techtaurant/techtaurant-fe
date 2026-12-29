import { useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';

import { getMessagesQueryKey, type MessageResponse } from '@/entities/message';
import { flushQueryUpdates } from '@/entities/message/testing/blockable-conversation';
import { createMessage } from '@/entities/message/testing/create-message';
import { startGoogleLogin } from '@/entities/user';
import { MessageCardWithActions } from '@/features/message-interactions/ui/message-card-with-actions';
import { getQueryClient, ReactQueryProvider } from '@/shared/api/react-query-provider';
import { toast, Toaster } from '@/shared/ui/toast';

jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

const HANA = { id: 'hana', name: '하나', handle: 'hana.dev' };
const MINSU = { id: 'minsu', name: '민수', handle: 'minsu' };
const ROOMS = [{ id: 'db', name: 'PostgreSQL' }];
const POST = { id: 'post-1', title: '체크포인트 튜닝', contentPreview: '', coauthors: [], readingMinutes: 5 };
const MESSAGE = createMessage({ id: 'root', author: HANA, rooms: ROOMS, content: '맨 위 메시지' });
const REPLY = createMessage({ id: 'reply', kind: 'REPLY', author: MINSU, rooms: ROOMS, content: '답글' });

const REACTION_FAILED_NOTICE = '추천하지 못했어요. 잠시 후 다시 시도해 주세요.';

const getRows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-slot="message"]')];
const getActionNames = (row: HTMLElement) => {
  const actions = row.querySelectorAll('[data-slot="message-footer"] :is(a, button)');
  return [...actions].map((action) => action.getAttribute('aria-label'));
};

const renderCard = (card: ReactElement) => render(card, { wrapper: ReactQueryProvider });

const createResponse = (data: unknown, status = 200): Response => {
  const headers = new Headers({ 'content-type': 'application/json' });
  const clone = () => createResponse(data, status);
  return { ok: status < 400, status, headers, clone, json: async () => ({ data }) } as Response;
};

// 버튼은 상태를 따로 갖지 않으므로, 목록 조회에 넣은 메시지를 읽어 그린다.
function MessageList({ name, readMessage }: { name: string; readMessage: () => Promise<MessageResponse> }) {
  const queryKey = [...getMessagesQueryKey(), name];
  const { data: message } = useQuery({ queryKey, queryFn: readMessage, staleTime: Infinity });

  return <section aria-label={name}>{message && <MessageCardWithActions message={message} />}</section>;
}

describe('MessageCardWithActions', () => {
  beforeEach(() => {
    // "더 보기"가 로그인한 사람을 묻는다. 여기서는 답을 기다리는 채로 둔다.
    global.fetch = () => new Promise(() => {});
    // 토스트가 화면의 움직임 설정을 묻는데 jsdom에는 없다.
    window.matchMedia = jest
      .fn()
      .mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });
  });

  afterEach(() => {
    getQueryClient().clear();
    act(() => void toast.dismiss());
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

  it('맨 위 메시지에는 "답글 달기", "추천", "비추천", "공유"가 차례로 있고 답글에는 "공유"가 없다', () => {
    const { container } = renderCard(
      <MessageCardWithActions message={MESSAGE} replies={[REPLY]} onReply={jest.fn()} />,
    );

    // 버튼이 늘면 이 목록에 제자리로 더한다. 정하지 않은 버튼이 끼어들거나 순서가 바뀌면 실패해야 한다.
    expect(getRows(container).map(getActionNames)).toEqual([
      ['답글 달기', '추천', '비추천', '공유'],
      ['답글 달기', '추천', '비추천'],
    ]);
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

    afterEach(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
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

  describe('추천과 비추천', () => {
    const readMessage = jest.fn<Promise<MessageResponse>, []>();
    let sentLikeStatuses: string[];
    // 추천 요청의 응답이다. 앞에서부터 하나씩 쓰고, 다 쓰면 바로 성공한다.
    let likeResponses: Promise<Response>[];
    let meResponse: Response;

    beforeEach(() => {
      readMessage.mockReset();
      sentLikeStatuses = [];
      likeResponses = [];
      meResponse = createResponse(HANA);
      global.fetch = async (input, init) => {
        if (String(input).endsWith('/users/me')) return meResponse;
        expect(String(input)).toMatch(/\/api\/messages\/root\/like$/);
        sentLikeStatuses.push(JSON.parse(String(init?.body)).likeStatus);
        return likeResponses.shift() ?? createResponse(null);
      };
    });

    // 다음 추천 요청의 응답을 붙잡는다. 돌려준 함수로 성공이나 실패를 보낸다.
    const holdLikeResponse = () => {
      const { promise, resolve } = Promise.withResolvers<Response>();
      likeResponses.push(promise);
      return (status = 200) => act(async () => resolve(createResponse(null, status)));
    };

    // 같은 메시지가 목록 둘에 있는 화면이다.
    const openLists = async (message: Partial<MessageResponse> = {}) => {
      const createScreen = (names: string[]) => (
        <>
          {names.map((name) => (
            <MessageList key={name} name={name} readMessage={readMessage} />
          ))}
          <Toaster />
        </>
      );
      ['홈', '방'].forEach((name) => {
        getQueryClient().setQueryData([...getMessagesQueryKey(), name], { ...MESSAGE, likeCount: 15, ...message });
      });
      const { rerender } = renderCard(createScreen(['홈', '방']));
      await waitFor(() => expect(getQueryClient().isFetching()).toBe(0));
      return { leaveHome: () => rerender(createScreen(['방'])) };
    };

    const getButton = (name: string, list = '홈') => {
      return within(screen.getByRole('region', { name: list })).getByRole('button', { name });
    };
    const press = (name: string, list?: string) => fireEvent.click(getButton(name, list));
    const readVote = (list: string) => {
      const isPressed = (name: string) => getButton(name, list).getAttribute('aria-pressed') === 'true';
      const score = within(screen.getByRole('region', { name: list })).getByTestId('vote-score').textContent;
      return `${isPressed('추천') ? '추천 ' : ''}${isPressed('비추천') ? '비추천 ' : ''}${score}`;
    };
    const waitForVote = (vote: string) => {
      return waitFor(() => expect([readVote('홈'), readVote('방')]).toEqual([vote, vote]));
    };

    it('"추천"을 켜고 끄면 같은 메시지가 있는 모든 목록이 함께 바뀌고, 목록을 다시 읽지 않는다', async () => {
      await openLists();

      press('추천');
      await waitForVote('추천 16');
      press('추천');
      await waitForVote('15');

      await waitFor(() => expect(sentLikeStatuses).toEqual(['LIKE', 'NONE']));
      expect(readMessage).not.toHaveBeenCalled();
    });

    it('추천한 메시지에 "비추천"을 누르면 추천이 풀리고 비추천이 켜진다', async () => {
      await openLists();

      press('추천');
      await waitForVote('추천 16');
      press('비추천');

      await waitForVote('비추천 14');
      await waitFor(() => expect(sentLikeStatuses).toEqual(['LIKE', 'DISLIKE']));
    });

    it('점수는 0과 음수도 보이고, 두 버튼의 설명으로 읽힌다', async () => {
      await openLists({ likeCount: 0 });
      expect(readVote('홈')).toBe('0');

      press('비추천');

      await waitForVote('비추천 -1');
      expect(getButton('추천')).toHaveAccessibleDescription('-1');
      expect(getButton('비추천')).toHaveAccessibleDescription('-1');
    });

    it('이미 추천한 메시지는 처음부터 "추천"이 눌려 있고, 따로 부르는 요청이 없다', async () => {
      await openLists({ likeStatus: 'LIKE' });

      expect(readVote('홈')).toBe('추천 15');
      expect(sentLikeStatuses).toEqual([]);
      expect(readMessage).not.toHaveBeenCalled();
    });

    it('응답이 오기 전에 바로 바뀌고, 요청이 실패하면 되돌리고 알린다', async () => {
      const respond = holdLikeResponse();
      await openLists();

      press('추천');
      await waitForVote('추천 16');
      await respond(500);

      await waitForVote('15');
      expect(screen.getByText(REACTION_FAILED_NOTICE)).toBeInTheDocument();
    });

    it('응답이 오기 전에 두 번 누르면 요청을 하나씩 차례로 보내고, 꺼진 채로 끝난다', async () => {
      const respondToFirst = holdLikeResponse();
      const respondToSecond = holdLikeResponse();
      await openLists();

      press('추천');
      await waitForVote('추천 16');
      press('추천');
      await waitForVote('15');
      expect(sentLikeStatuses).toEqual(['LIKE']);
      await respondToFirst();
      await flushQueryUpdates();
      expect(sentLikeStatuses).toEqual(['LIKE', 'NONE']);
      // 앞의 요청이 성공했다고 이미 끈 추천을 다시 켜지 않는다.
      expect(readVote('홈')).toBe('15');
      await respondToSecond();

      await waitForVote('15');
    });

    it('앞의 요청이 실패해도 뒤에 누른 것이 남아 있으면, 되돌리거나 알리지 않고 뒤의 것을 따른다', async () => {
      const respond = holdLikeResponse();
      await openLists();

      press('추천');
      await waitForVote('추천 16');
      press('비추천');
      await waitForVote('비추천 14');
      await respond(500);

      await waitFor(() => expect(sentLikeStatuses).toEqual(['LIKE', 'DISLIKE']));
      expect([readVote('홈'), readVote('방')]).toEqual(['비추천 14', '비추천 14']);
      expect(screen.queryByText(REACTION_FAILED_NOTICE)).not.toBeInTheDocument();
    });

    it.each([
      ['성공했으면 그 상태', 200, '추천 16'],
      ['실패했으면 처음 상태', 500, '15'],
    ])('다른 목록에서 이어 누른 요청이 실패하면, 앞의 요청이 %s로 되돌린다', async (_, firstStatus, vote) => {
      const respondToFirst = holdLikeResponse();
      const respondToSecond = holdLikeResponse();
      await openLists();

      press('추천', '홈');
      await waitForVote('추천 16');
      press('추천', '방');
      await waitForVote('15');
      await respondToFirst(firstStatus);
      await respondToSecond(500);
      await flushQueryUpdates();

      expect([readVote('홈'), readVote('방')]).toEqual([vote, vote]);
      expect(screen.getByText(REACTION_FAILED_NOTICE)).toBeInTheDocument();
    });

    it('누른 카드가 사라진 뒤에 요청이 실패해도, 남은 목록을 되돌리고 알린다', async () => {
      const respond = holdLikeResponse();
      const { leaveHome } = await openLists();

      press('추천');
      await waitForVote('추천 16');
      leaveHome();
      await respond(500);

      await waitFor(() => expect(readVote('방')).toBe('15'));
      expect(screen.getByText(REACTION_FAILED_NOTICE)).toBeInTheDocument();
    });

    it('요청하는 동안 다시 읽은 목록에 옛 값이 들어와도, 끝나면 모든 목록의 점수가 같다', async () => {
      const respond = holdLikeResponse();
      await openLists();
      readMessage.mockResolvedValue({ ...MESSAGE, likeCount: 15 });

      press('추천');
      await waitForVote('추천 16');
      await act(() => getQueryClient().refetchQueries({ queryKey: [...getMessagesQueryKey(), '홈'] }));
      await waitFor(() => expect(readVote('홈')).toBe('15'));
      await respond();

      await waitForVote('추천 16');
    });

    it('로그인하지 않고 누르면 로그인을 시작하고, 요청과 점수 변화가 없다', async () => {
      meResponse = createResponse(null, 401);
      await openLists();

      press('추천');

      expect(startGoogleLogin).toHaveBeenCalledTimes(1);
      expect(sentLikeStatuses).toEqual([]);
      expect(readVote('홈')).toBe('15');
    });

    it('누른 버튼의 아이콘만 움직이고, 처음 그릴 때는 움직이지 않는다', async () => {
      await openLists();
      const isAnimated = (name: string) => {
        return getButton(name).querySelector('svg')!.classList.contains('motion-safe:animate-action-pop');
      };
      expect(isAnimated('추천')).toBe(false);

      press('추천');

      expect([isAnimated('추천'), isAnimated('비추천')]).toEqual([true, false]);
    });
  });
});
