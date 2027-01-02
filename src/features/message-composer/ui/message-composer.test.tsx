import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';

import type { MessageComposerSubmission } from '@/entities/message';
import { startGoogleLogin, useGetMe } from '@/entities/user';
import { MessageComposer } from '@/features/message-composer/ui/message-composer';
import { ApiError } from '@/shared/api/api-error';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: jest.fn() }));
jest.mock('@/entities/user/lib/start-google-login', () => ({ startGoogleLogin: jest.fn() }));

const REPLY_TARGET = { messageId: 'i1', authorName: '데브옵스 리', content: '어제 장애 회고 정리하다가 느낀 점.' };
const SEND_FAILED_MESSAGE = '메시지를 보내지 못했어요. 잠시 후 다시 시도해 주세요.';
const MENTION_REFUSED_MESSAGE = '언급할 수 없는 사용자가 있어요. 해당 멘션을 지우고 다시 보내 주세요.';

const onSubmit = jest.fn<Promise<boolean>, [MessageComposerSubmission]>();

const setMe = (me: { data?: { id: string }; isPending: boolean }) => {
  jest.mocked(useGetMe).mockReturnValue(me as ReturnType<typeof useGetMe>);
};

const composer = (props: Partial<ComponentProps<typeof MessageComposer>> = {}) => (
  <>
    <MessageComposer placeholder="#incident에 메시지 보내기" onSubmit={onSubmit} {...props} />
    <Toaster />
  </>
);
const getTextarea = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: '메시지' });
const getSendButton = () => screen.getByRole('button', { name: '보내기' });
const pressEnter = (init = {}) => fireEvent.keyDown(getTextarea(), { key: 'Enter', keyCode: 13, ...init });

// 응답을 기다리는 동안의 일을 볼 수 있게, 끝내는 때를 테스트가 정한다.
const holdResponse = () => {
  const { promise, resolve, reject } = Promise.withResolvers<boolean>();
  onSubmit.mockReturnValueOnce(promise);

  return {
    succeed: () => act(async () => resolve(true)),
    fail: (error: Error) => act(async () => reject(error)),
  };
};

describe('메시지 입력창', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    onSubmit.mockReset().mockResolvedValue(true);
    stubViewportWidth(1440);
    setMe({ data: { id: 'my-id' }, isPending: false });
  });

  afterEach(() => {
    // 띄운 토스트는 다음 테스트의 화면에도 남으므로 지운다.
    toast.dismiss();
  });

  it('글칸과 "보내기"에 이름이 있고, 키 안내는 768px부터 보인다', () => {
    render(composer());

    expect(getTextarea()).toHaveAttribute('placeholder', '#incident에 메시지 보내기');
    expect(getSendButton()).toHaveClass('size-11', 'md:size-10');
    const keyHint = screen.getByText(/줄바꿈/);
    expect(keyHint).toHaveTextContent('Enter 보내기 · Shift+Enter 줄바꿈');
    expect(keyHint).toHaveClass('hidden', 'md:flex');
  });

  it('비었거나 공백뿐이면 "보내기"가 꺼져 있고 Enter로도 보내지 않는다', async () => {
    const user = userEvent.setup();
    render(composer());

    pressEnter();
    expect(getSendButton()).toBeDisabled();
    await user.type(getTextarea(), '   ');
    pressEnter();

    expect(getSendButton()).toBeDisabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('Enter나 "보내기"로 앞뒤 공백을 뗀 글자를 한 번씩 넘기고, 비운 글칸에 포커스를 둔다', async () => {
    const user = userEvent.setup();
    render(composer());

    await user.type(getTextarea(), '  TTL 이유는 문서에 남겨요  {Enter}');
    expect(onSubmit.mock.calls).toEqual([[{ content: 'TTL 이유는 문서에 남겨요' }]]);
    expect(getTextarea()).toHaveValue('');
    expect(getTextarea()).toHaveFocus();

    await user.type(getTextarea(), '문서 링크도 남길게요');
    await user.click(getSendButton());
    expect(onSubmit.mock.calls.slice(1)).toEqual([[{ content: '문서 링크도 남길게요' }]]);
    expect(getTextarea()).toHaveValue('');
    expect(getTextarea()).toHaveFocus();
  });

  it('Shift, Ctrl, Alt, Command와 함께 누른 Enter는 보내지 않고 글칸의 동작에 맡긴다', async () => {
    render(composer());
    await userEvent.type(getTextarea(), '첫 줄');

    for (const modifier of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey']) {
      const isLeftToTextarea = pressEnter({ [modifier]: true });
      expect(isLeftToTextarea).toBe(true);
    }
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(getTextarea(), '{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('한글을 조합하는 중이거나 누르고 있어 반복된 Enter는 보내지도 줄을 바꾸지도 않는다', async () => {
    render(composer());
    await userEvent.type(getTextarea(), '안녕');

    for (const init of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }]) {
      const isLeftToTextarea = pressEnter(init);
      expect(isLeftToTextarea).toBe(false);
    }

    expect(onSubmit).not.toHaveBeenCalled();
    expect(getTextarea()).toHaveValue('안녕');
  });

  it('줄바꿈이 든 글을 쓰면 여러 줄 모양이 되고, 보내면 한 줄 모양으로 돌아온다', async () => {
    const user = userEvent.setup();
    render(composer());

    await user.type(getTextarea(), '첫 줄{Shift>}{Enter}{/Shift}둘째 줄');
    expect(getTextarea().closest('[data-multiline]')).toHaveAttribute('data-multiline', 'true');

    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledWith({ content: '첫 줄\n둘째 줄' });
    expect(getTextarea().closest('[data-multiline]')).toHaveAttribute('data-multiline', 'false');
  });

  it('답글 모드가 되면 쓰던 글을 두고 글칸에 포커스를 옮기며, 보내면 답할 메시지의 id를 넘긴다', async () => {
    const user = userEvent.setup();
    const onCancelReply = jest.fn();
    const { rerender } = render(composer());
    await user.type(getTextarea(), '저도 ');
    act(() => getTextarea().blur());

    rerender(composer({ replyTarget: REPLY_TARGET, onCancelReply }));
    const band = screen.getByText(/님에게 답글/);
    expect(band).toHaveTextContent(`데브옵스 리님에게 답글 · ${REPLY_TARGET.content}`);
    expect(getTextarea()).toHaveAttribute('placeholder', '답글 남기기');
    expect(getTextarea()).toHaveFocus();

    await user.keyboard('같은 증상이었어요{Enter}');
    expect(onSubmit.mock.calls).toEqual([[{ content: '저도 같은 증상이었어요', replyToMessageId: 'i1' }]]);

    await user.click(screen.getByRole('button', { name: '답글 취소' }));
    expect(onCancelReply).toHaveBeenCalledTimes(1);
    expect(getTextarea()).toHaveFocus();
  });

  it('받은 띠를 글칸 위에 보이고, 답글을 쓰는 동안에는 답글 띠만 보인다', () => {
    const contextBand = <p>12번째 줄</p>;
    const { rerender } = render(composer({ contextBand }));
    const band = screen.getByText('12번째 줄');
    expect(band.compareDocumentPosition(getTextarea())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    rerender(composer({ contextBand, replyTarget: REPLY_TARGET }));

    expect(screen.queryByText('12번째 줄')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '답글 취소' })).toBeInTheDocument();
  });

  it('답글을 보내지 못하면 글을 되돌리고 답글 대상을 그대로 둔다', async () => {
    const onCancelReply = jest.fn();
    render(composer({ replyTarget: REPLY_TARGET, onCancelReply }));
    onSubmit.mockRejectedValueOnce(new ApiError({ httpStatus: 400, customStatusCode: 11008 }));

    await userEvent.type(getTextarea(), '@hana 봐 주세요{Enter}');

    expect(await screen.findByText(MENTION_REFUSED_MESSAGE)).toBeInTheDocument();
    expect(getTextarea()).toHaveValue('@hana 봐 주세요');
    expect(screen.getByRole('button', { name: '답글 취소' })).toBeInTheDocument();
    expect(onCancelReply).not.toHaveBeenCalled();
  });

  it('화면이 보내지 않으면 글만 되돌리고, 요청이 실패하면 글을 되돌리고 알린다', async () => {
    const user = userEvent.setup();
    render(composer());
    onSubmit.mockResolvedValueOnce(false);
    await user.type(getTextarea(), '보낸 글{Enter}');
    expect(getTextarea()).toHaveValue('보낸 글');
    expect(screen.queryByText(SEND_FAILED_MESSAGE)).not.toBeInTheDocument();

    onSubmit.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    pressEnter();

    expect(await screen.findByText(SEND_FAILED_MESSAGE)).toBeInTheDocument();
    expect(getTextarea()).toHaveValue('보낸 글');
    expect(getSendButton()).toBeEnabled();
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('응답이 오기 전에는 또 보내지 않는다. 성공하면 새로 쓴 글이 그대로 있고, 실패하면 보낸 글이 그 위에 붙는다', async () => {
    const user = userEvent.setup();
    render(composer());
    const firstResponse = holdResponse();
    await user.type(getTextarea(), '보낸 글');
    // 화면이 다시 그려지기 전에 잇따라 누른 Enter다.
    act(() => {
      pressEnter();
      pressEnter();
    });
    await user.type(getTextarea(), '새 글{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(getTextarea()).toHaveValue('새 글');
    expect(getSendButton()).toBeDisabled();
    expect(getSendButton().querySelector('.animate-spin')).toBeInTheDocument();

    await firstResponse.succeed();
    expect(getTextarea()).toHaveValue('새 글');
    expect(getSendButton()).toBeEnabled();

    const secondResponse = holdResponse();
    await user.type(getTextarea(), '{Enter}더 쓴 글');
    await secondResponse.fail(new ApiError({ httpStatus: 400, customStatusCode: 11004 }));
    expect(getTextarea()).toHaveValue('새 글\n더 쓴 글');
    expect(await screen.findByText(SEND_FAILED_MESSAGE)).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('새 글의 한글을 조합하는 중에 실패하면, 조합이 끝난 뒤에 보낸 글을 되돌린다', async () => {
    render(composer());
    const response = holdResponse();
    await userEvent.type(getTextarea(), '보낸 글{Enter}');
    fireEvent.compositionStart(getTextarea());
    fireEvent.change(getTextarea(), { target: { value: '가' } });

    await response.fail(new ApiError({ httpStatus: 500 }));
    expect(getTextarea()).toHaveValue('가');

    fireEvent.change(getTextarea(), { target: { value: '각' } });
    fireEvent.compositionEnd(getTextarea());
    expect(getTextarea()).toHaveValue('보낸 글\n각');
  });

  it('언급이 거절되면 쓴 그대로 되돌리고 멘션을 지우라고만 알리며, 지우고 다시 보낼 수 있다', async () => {
    const user = userEvent.setup();
    render(composer());
    const response = holdResponse();
    await user.type(getTextarea(), '  @hana 봐 주세요 {Enter}새 글');

    // 서버의 문구는 언어에 따라 달라, 코드로 고른 문구를 보인다.
    await response.fail(
      new ApiError({ httpStatus: 400, customStatusCode: 11008, message: 'Some users cannot be mentioned.' }),
    );

    expect(await screen.findAllByText(MENTION_REFUSED_MESSAGE)).toHaveLength(1);
    expect(screen.queryByText(SEND_FAILED_MESSAGE)).not.toBeInTheDocument();
    expect(getTextarea()).toHaveValue('  @hana 봐 주세요 \n새 글');

    await user.clear(getTextarea());
    await user.type(getTextarea(), '봐 주세요{Enter}');
    expect(onSubmit).toHaveBeenLastCalledWith({ content: '봐 주세요' });
    expect(getTextarea()).toHaveValue('');
  });

  it('앞뒤 공백을 떼고 2,000자를 넘으면 "보내기"가 꺼지고 글자 수가 글칸의 설명으로 보인다', () => {
    render(composer());

    fireEvent.change(getTextarea(), { target: { value: ` ${'가'.repeat(2001)} ` } });
    pressEnter();
    expect(getSendButton()).toBeDisabled();
    expect(screen.getByText('2,001/2,000')).toBeInTheDocument();
    expect(getTextarea()).toHaveAccessibleDescription('2,001/2,000');
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(getTextarea(), { target: { value: ` ${'가'.repeat(2000)} ` } });
    expect(getSendButton()).toBeEnabled();
    expect(screen.queryByText(/\/2,000/)).not.toBeInTheDocument();
  });

  it('로그인하지 않은 사람은 Tab으로 지나갈 수 있고, 글칸을 누르거나 글자를 치면 로그인이 시작된다', async () => {
    const user = userEvent.setup();
    setMe({ data: undefined, isPending: false });
    render(composer());

    await user.tab();
    expect(getTextarea()).toHaveFocus();
    await user.tab();
    expect(startGoogleLogin).not.toHaveBeenCalled();

    await user.click(getTextarea());
    expect(startGoogleLogin).toHaveBeenCalledTimes(1);
    await user.keyboard('a');
    expect(startGoogleLogin).toHaveBeenCalledTimes(2);
    expect(getTextarea()).toHaveValue('');
  });

  it('로그인을 확인하는 중에 누르거나 치면 아무 일도 없다', async () => {
    setMe({ data: undefined, isPending: true });
    render(composer());

    await userEvent.type(getTextarea(), 'a');

    expect(startGoogleLogin).not.toHaveBeenCalled();
    expect(getTextarea()).toHaveValue('');
  });
});
