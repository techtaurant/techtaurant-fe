import type { Ref } from 'react';

import { useGetSearchSummary } from '@/entities/search';
import { Badge } from '@/shared/ui/badge';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';
import { countSearchResults, SEARCH_TABS, type SearchTabId } from '@/views/search/model/search-tabs';

const GROUP_LABEL = '검색 결과 종류';

type Props = {
  keyword: string;
  activeTab: SearchTabId;
  onOpenTab: (tab: SearchTabId) => void;
  ref: Ref<HTMLDivElement>;
};

export function SearchTabChips({ keyword, activeTab, onOpenTab, ref }: Props) {
  const { data: summary } = useGetSearchSummary(keyword);
  const resultCounts = summary && countSearchResults(summary);

  return (
    // 옆으로 미는 칸은 위아래로도 넘친 것을 자르므로 포커스 테두리가 보일 자리를 둔다.
    <div ref={ref} className="-mx-page-gutter px-page-gutter -my-1 overflow-x-auto py-1">
      <ToggleGroup value={[activeTab]} variant="chip" size="chip" aria-label={GROUP_LABEL}>
        {SEARCH_TABS.map(({ id, label }) => (
          // 고른 칩을 다시 눌러도 그대로 남도록 onValueChange가 아니라 onClick으로 바꾼다.
          <ToggleGroupItem
            key={id}
            value={id}
            data-tab={id}
            aria-label={resultCounts && `${label}, 결과 ${resultCounts[id]}개`}
            onClick={() => onOpenTab(id)}
          >
            {label}
            {resultCounts && (
              <Badge variant="count" aria-hidden>
                {resultCounts[id]}
              </Badge>
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
