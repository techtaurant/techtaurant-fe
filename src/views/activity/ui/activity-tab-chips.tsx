import { useEffect, useRef } from 'react';

import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';
import { ACTIVITY_TABS, type ActivityTab, parseActivityTab } from '@/views/activity/config/activity-tabs';

type Props = {
  selectedTab: ActivityTab;
  onSelectTab: (tab: ActivityTab) => void;
};

export function ActivityTabChips({ selectedTab, onSelectTab }: Props) {
  const chipRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const selectedChip = chipRowRef.current?.querySelector('[aria-pressed="true"]');
    selectedChip?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedTab]);

  // 가로 스크롤 영역이 포커스 테두리를 자르지 않도록 위아래 3px을 확보한다.
  return (
    <div ref={chipRowRef} className="-mx-4 -my-0.75 scroll-px-4 overflow-x-auto px-4 py-0.75">
      <ToggleGroup
        value={[selectedTab.value]}
        onValueChange={([value]) => {
          if (value && value !== selectedTab.value) onSelectTab(parseActivityTab(value));
        }}
        variant="chip"
        size="chip"
        aria-label="알림 종류"
      >
        {ACTIVITY_TABS.map(({ value, label }) => (
          <ToggleGroupItem key={value} value={value}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
