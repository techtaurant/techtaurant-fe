import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';

import { AgentTokenScopeField } from '@/features/agent-token-create/ui/agent-token-scope-field';
import type { CreateAgentTokenRequestScopesItem } from '@/shared/api/generated';

function renderField(scopes: CreateAgentTokenRequestScopesItem[] = []) {
  const firstScopeCheckboxRef = createRef<HTMLElement>();
  const onScopesChange = jest.fn();
  const field = (selected: CreateAgentTokenRequestScopesItem[], isScopeMissing = false) => (
    <AgentTokenScopeField
      scopes={selected}
      onScopesChange={onScopesChange}
      isScopeMissing={isScopeMissing}
      firstScopeCheckboxRef={firstScopeCheckboxRef}
    />
  );
  const { rerender } = render(field(scopes));
  return {
    firstScopeCheckboxRef,
    onScopesChange,
    update: (selected: CreateAgentTokenRequestScopesItem[], missing = false) => rerender(field(selected, missing)),
  };
}

it('범위 카드에 읽기, 초안 쓰기, 메시지·답글, 바로 발행 순으로 배지와 설명을 보인다', () => {
  renderField();

  const group = screen.getByRole('group', { name: '범위' });
  const cards = within(group).getAllByTestId('token-scope-option');
  const expected = [
    ['읽기', '방·글·링크 조회, find_link로 중복 판정'],
    ['초안 쓰기', '블로그 글 초안을 만들어 사람 검토 대기열에 올려요'],
    ['메시지·답글', '방에 메시지를 올리고 답글을 달아요'],
    ['바로 발행', '검토 없이 글을 발행해요. 권장하지 않아요'],
  ];
  expect(cards).toHaveLength(expected.length);
  expected.forEach(([label, description], index) => {
    const card = within(cards[index]);
    expect(card.getByText(label)).toHaveAttribute('data-slot', 'badge');
    expect(card.getByText(description)).toBeVisible();
    expect(card.getByRole('checkbox')).toBeVisible();
  });
});

it('카드와 설명을 눌러 해당 범위를 켜고 꺼도 다른 선택은 유지한다', async () => {
  const user = userEvent.setup();
  const { onScopesChange, update } = renderField(['READ']);
  const reply = () => screen.getAllByTestId('token-scope-option')[2];
  const checkbox = () => within(reply()).getByRole('checkbox');
  expect(checkbox()).not.toBeChecked();

  await user.click(reply());
  expect(onScopesChange).toHaveBeenCalledWith(['READ', 'REPLY']);
  update(['READ', 'REPLY']);
  expect(checkbox()).toBeChecked();

  await user.click(within(reply()).getByText('방에 메시지를 올리고 답글을 달아요'));
  expect(onScopesChange).toHaveBeenCalledTimes(2);
  expect(onScopesChange).toHaveBeenLastCalledWith(['READ']);
  update(['READ']);
  expect(checkbox()).not.toBeChecked();
  expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
});

it('바로 발행 카드는 항상 경고색 테두리이고 선택했을 때만 경고를 보인다', () => {
  const { update } = renderField();
  const publish = () => screen.getAllByTestId('token-scope-option')[3];
  expect(publish()).toHaveClass('border-destructive');
  expect(screen.queryByRole('alert')).toBeNull();

  update(['PUBLISH']);
  expect(publish()).toHaveClass('border-destructive');
  const warning = screen.getByRole('alert');
  expect(within(warning).getByText('바로 발행은 권장하지 않아요')).toBeVisible();
  expect(warning).toHaveTextContent(
    '이 토큰으로 올린 글은 사람 검토 없이 바로 공개돼요. 초안 쓰기로 검토 대기열을 거치게 하는 쪽을 권해요.',
  );

  update([]);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(publish()).toHaveClass('border-destructive');
});

it('범위 오류가 있을 때만 안내를 표시하고 범위 그룹의 설명으로 연결한다', () => {
  const { update } = renderField();
  const group = () => screen.getByRole('group', { name: '범위' });
  const error = '범위를 하나 이상 골라 주세요.';
  expect(screen.queryByText(error)).toBeNull();

  update([], true);
  expect(screen.getByRole('alert')).toHaveTextContent(error);
  expect(group()).toHaveAccessibleDescription(error);

  update(['DRAFT']);
  expect(screen.queryByText(error)).toBeNull();
  expect(group()).not.toHaveAttribute('aria-describedby');
});

it('폼에서 첫 체크박스에 초점을 보내면 읽기에 초점이 간다', () => {
  const { firstScopeCheckboxRef } = renderField();
  const first = screen.getAllByRole('checkbox')[0];

  firstScopeCheckboxRef.current?.focus();

  expect(firstScopeCheckboxRef.current).toBe(first);
  expect(first).toHaveFocus();
});
