import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { type PostLikeStatus } from '@/entities/post-detail';
import { startGoogleLogin, useGetMe } from '@/entities/user';
import { PostVoteControl } from '@/features/post-detail-interactions/ui/post-vote-control';

jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: jest.fn() }));
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const setMe = (me?: { id: string }) => {
  jest.mocked(useGetMe).mockReturnValue({ data: me, isPending: false } as ReturnType<typeof useGetMe>);
};

const renderVoteControl = (likeStatus: PostLikeStatus, likeCount = 0) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PostVoteControl postId="post-id" likeStatus={likeStatus} likeCount={likeCount} />
    </QueryClientProvider>,
  );
};

const getVoteButton = (name: '추천' | '비추천') => screen.getByRole('button', { name });
const getSentRequests = () => fetchMock.mock.calls.map(([url, init]) => [String(url), init?.method, init?.body]);

describe('글 추천 묶음', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setMe({ id: 'my-id' });
    fetchMock.mockReset().mockReturnValue(new Promise(() => {}));
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    { likeStatus: 'LIKE', isLiked: 'true', isDisliked: 'false' },
    { likeStatus: 'DISLIKE', isLiked: 'false', isDisliked: 'true' },
    { likeStatus: 'NONE', isLiked: 'false', isDisliked: 'false' },
  ] as const)(
    '$likeStatus이면 추천은 $isLiked, 비추천은 $isDisliked로 켜지고, 음수인 점수도 보이며 두 버튼의 설명이 된다',
    ({ likeStatus, isLiked, isDisliked }) => {
      renderVoteControl(likeStatus, -3);

      expect(screen.getByRole('group', { name: '추천' })).toBeInTheDocument();
      expect(getVoteButton('추천')).toHaveAttribute('aria-pressed', isLiked);
      expect(getVoteButton('비추천')).toHaveAttribute('aria-pressed', isDisliked);
      expect(screen.getByTestId('vote-score')).toHaveTextContent(/^-3$/);
      expect(getVoteButton('추천')).toHaveAccessibleDescription('-3');
      expect(getVoteButton('비추천')).toHaveAccessibleDescription('-3');
    },
  );

  it.each([
    { likeStatus: 'NONE', pressed: '추천', nextLikeStatus: 'LIKE' },
    { likeStatus: 'LIKE', pressed: '추천', nextLikeStatus: 'NONE' },
    { likeStatus: 'LIKE', pressed: '비추천', nextLikeStatus: 'DISLIKE' },
    { likeStatus: 'DISLIKE', pressed: '비추천', nextLikeStatus: 'NONE' },
  ] as const)(
    '$likeStatus일 때 "$pressed"을 누르면 $nextLikeStatus를 보낸다',
    async ({ likeStatus, pressed, nextLikeStatus }) => {
      renderVoteControl(likeStatus);

      fireEvent.click(getVoteButton(pressed));

      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(getSentRequests()).toEqual([
        [expect.stringMatching(/\/api\/posts\/post-id\/like$/), 'POST', JSON.stringify({ likeStatus: nextLikeStatus })],
      ]);
    },
  );

  it('요청이 가는 동안 다시 눌러도 더 보내지 않고, 누른 버튼에 포커스가 남는다', async () => {
    renderVoteControl('NONE');
    act(() => getVoteButton('추천').focus());

    fireEvent.click(getVoteButton('추천'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    fireEvent.click(getVoteButton('추천'));
    fireEvent.click(getVoteButton('비추천'));
    await act(async () => {});

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getVoteButton('추천')).toBeEnabled();
    expect(getVoteButton('추천')).toHaveFocus();
  });

  it('로그인하지 않고 누르면 로그인을 시작하고 요청을 보내지 않는다', async () => {
    setMe(undefined);
    renderVoteControl('NONE');

    fireEvent.click(getVoteButton('추천'));
    await act(async () => {});

    expect(startGoogleLogin).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
