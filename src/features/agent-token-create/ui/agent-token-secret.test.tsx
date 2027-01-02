import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AgentTokenSecret } from '@/features/agent-token-create/ui/agent-token-secret';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { Dialog, DialogContent } from '@/shared/ui/dialog';
import { toast, Toaster } from '@/shared/ui/toast';

const secret = `bz_live_${'testOnly01234567'.repeat(6)}`;
const success = '토큰을 복사했어요';
const failure = '토큰을 복사하지 못했어요. 값을 길게 눌러 직접 복사해 주세요';

afterEach(() => {
  jest.restoreAllMocks();
  toast.dismiss();
});

async function showSecret() {
  stubViewportWidth(390);
  const user = userEvent.setup();
  const writeText = jest.spyOn(navigator.clipboard, 'writeText');
  // 이미 열린 창에서 단계만 바뀌므로 창이 첫 버튼에 자동으로 초점을 주지 않게 한다.
  render(
    <>
      <Dialog defaultOpen>
        <DialogContent showCloseButton={false} initialFocus={false}>
          <AgentTokenSecret secret={secret} />
        </DialogContent>
      </Dialog>
      <Toaster />
    </>,
  );
  const dialog = await screen.findByRole('dialog', { name: '토큰을 만들었어요' });
  const copy = within(dialog).getByRole('button', { name: '토큰 원문 복사' });
  return { user, dialog, copy, writeText };
}

it('원문이 한 번만 보인다고 안내하고 긴 값도 줄을 바꿔 전체를 선택할 수 있게 한다', async () => {
  const { dialog, copy, writeText } = await showSecret();

  expect(dialog).toHaveAccessibleDescription('복사해서 MCP 클라이언트의 BUZZET_TOKEN 환경 변수에 넣어 두세요.');
  const alert = within(dialog).getByRole('alert');
  expect(within(alert).getByText('이 값은 지금 한 번만 보여요')).toBeVisible();
  expect(
    within(alert).getByText('다이얼로그를 닫으면 다시 볼 수 없어요. 잃어버리면 토큰을 폐기하고 새로 만들어 주세요.'),
  ).toBeVisible();
  const value = within(dialog).getByTestId('agent-token-secret');
  expect(value).toBeVisible();
  expect(value.textContent).toBe(secret);
  expect(value).toHaveClass('font-mono', 'select-all', 'break-all');
  expect(copy).toHaveTextContent('복사');
  expect(copy).toHaveAttribute('aria-label', '토큰 원문 복사');
  expect(copy).toHaveClass('bg-primary');
  expect(writeText).not.toHaveBeenCalled();
});

it('원문 단계에서 복사 버튼에 초점이 가고 Enter를 누르면 원문만 복사하고 알린다', async () => {
  const { user, copy, writeText } = await showSecret();
  await waitFor(() => expect(copy).toHaveFocus());

  await user.keyboard('{Enter}');

  expect(await screen.findByText(success)).toBeVisible();
  expect(writeText.mock.calls).toEqual([[secret]]);
  expect(screen.queryByText(failure)).toBeNull();
});

it('클립보드에 쓰지 못하면 직접 복사하는 방법을 알리고 원문을 그대로 둔다', async () => {
  const { user, dialog, copy, writeText } = await showSecret();
  writeText.mockRejectedValueOnce(new DOMException('복사 권한이 없어요', 'NotAllowedError'));

  await user.click(copy);

  expect(await screen.findByText(failure)).toBeVisible();
  expect(screen.queryByText(success)).toBeNull();
  expect(writeText.mock.calls).toEqual([[secret]]);
  expect(within(dialog).getByText(secret)).toBeVisible();
});

it('테두리 모양의 닫기 버튼으로 창을 닫으면 원문이 사라지고 주소와 브라우저 저장소에 남지 않는다', async () => {
  const { user, dialog } = await showSecret();
  const close = within(dialog).getByRole('button', { name: '닫기' });
  expect(close).toHaveClass('border-border', 'bg-background');

  await user.click(close);

  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(screen.queryByText(secret)).toBeNull();
  expect(window.location.href).not.toContain(secret);
  expect(JSON.stringify(localStorage)).not.toContain(secret);
  expect(JSON.stringify(sessionStorage)).not.toContain(secret);
});
