import type { UnreadKind } from '@/widgets/app-shell/config/navigation';

// 색만으로 알리지 않도록 메뉴 이름 뒤에 화면 낭독기용으로 붙이는 설명이다.
const UNREAD_DESCRIPTIONS: Record<UnreadKind, string> = {
  activity: '읽지 않은 알림 있음',
  rooms: '읽지 않은 메시지 있음',
};

type Props = {
  unreadKind: UnreadKind;
};

// 메뉴 아이콘을 감싼 relative 요소 안에 두면 오른쪽 위에 붙는다.
export function UnreadDot({ unreadKind }: Props) {
  return (
    <span
      aria-hidden
      data-testid={`unread-dot-${unreadKind}`}
      className="bg-destructive absolute -top-0.5 -right-0.5 size-2 rounded-full"
    />
  );
}

export function UnreadDescription({ unreadKind }: Props) {
  return <span className="sr-only"> {UNREAD_DESCRIPTIONS[unreadKind]}</span>;
}
