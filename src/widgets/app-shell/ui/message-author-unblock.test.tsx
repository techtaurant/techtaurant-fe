import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  BLOCK_TARGET,
  isTargetShown,
  MASKED_REPLY_TEXT,
  renderWithConversation,
  setUpBlockableServer,
} from '@/entities/message/testing/blockable-conversation';
import { createMessage } from '@/entities/message/testing/create-message';
import { MessageRowWithActions } from '@/features/message-interactions';
import { ProfileMenu } from '@/widgets/app-shell/ui/profile-menu';

const ME = { ...createMessage().author, email: 'me@example.com', profileImageUrl: '' };
const profileMenu = (
  <ProfileMenu
    user={ME}
    trigger={<button>프로필 메뉴</button>}
    side="bottom"
    align="end"
    onProfileEditOpen={jest.fn()}
  />
);

// 차단은 메시지의 "더 보기"가, 해제는 프로필 메뉴의 "차단한 계정"이 한다. 두 기능을 함께 가져올 수 있는 이 층에서 확인한다.
describe('메시지에서 차단한 사람을 "차단한 계정"에서 풀기', () => {
  setUpBlockableServer();

  beforeAll(() => {
    // Base UI는 메뉴 항목을 고를 때 PointerEvent를 만드는데 jsdom에는 PointerEvent가 없다.
    Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
  });

  it('새로고침하지 않아도 가려졌던 답글과 멘션이 다시 보인다', async () => {
    const user = userEvent.setup();
    renderWithConversation(profileMenu, (row) => <MessageRowWithActions {...row} />);
    const targetContent = await screen.findByText('p99도 보셨나요?');
    const targetRow = targetContent.closest<HTMLElement>('[data-slot="message"]')!;
    await user.click(within(targetRow).getByRole('button', { name: '더 보기' }));
    await user.click(await screen.findByRole('menuitem', { name: '이 사용자 차단하기' }));
    await user.click(await screen.findByRole('button', { name: '차단하기' }));
    await screen.findByText(`${BLOCK_TARGET.name}님을 차단했어요`);
    expect(screen.getByText(MASKED_REPLY_TEXT)).toBeInTheDocument();
    expect(isTargetShown()).toBe(false);

    await user.click(screen.getByRole('button', { name: '프로필 메뉴' }));
    await user.click(await screen.findByRole('menuitem', { name: '차단한 계정' }));
    await user.click(await screen.findByRole('button', { name: '차단 해제' }));
    await screen.findByText('차단한 계정이 없어요');
    await user.click(screen.getByRole('button', { name: '닫기' }));

    await waitFor(() => expect(screen.queryByText(MASKED_REPLY_TEXT)).not.toBeInTheDocument());
    expect(screen.getByText('p99도 보셨나요?')).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: '@front.jun' })).toHaveLength(2);
  });
});
