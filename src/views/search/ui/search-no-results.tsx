import { SearchX } from 'lucide-react';
import { useContext } from 'react';

import { useGetSearchSummary } from '@/entities/search';
import { Button } from '@/shared/ui/button';
import {
  countSearchResults,
  findTabWithMostResults,
  type ResultTabId,
  type SearchTabId,
} from '@/views/search/model/search-tabs';
import { SearchSuggestedTermContext } from '@/views/search/model/use-search-state';
import { getSuggestedRoomsTitle, useSuggestedRooms } from '@/views/search/model/use-suggested-rooms';
import { SearchEmptyState } from '@/views/search/ui/search-empty-state';

const NO_RESULTS_DESCRIPTION = '다른 낱말로 찾아보세요.';
const OTHER_TYPES_DESCRIPTION = '다른 종류에서는 결과를 찾았어요.';

type Props = {
  keyword: string;
  tab: SearchTabId;
  onOpenTab: (tab: ResultTabId) => void;
};

export function SearchNoResults({ keyword, tab, onOpenTab }: Props) {
  // 묶음은 칩이 읽는다. 여기서도 요청하면 결과가 없는 탭을 열 때마다 요청이 늘 수 있다.
  const { data: summary, isPlaceholderData } = useGetSearchSummary(keyword, { enabled: false });
  // 새 답을 기다리는 동안 남아 있는 수는 앞 검색어의 것이라 권하는 데 쓰지 않는다.
  const resultCounts = summary && !isPlaceholderData ? countSearchResults(summary) : undefined;
  // 목록이 비었는데 받아 둔 수가 남아 있어도 지금 보는 종류는 권하지 않는다.
  const suggestedTab = resultCounts && findTabWithMostResults({ ...resultCounts, [tab]: 0 });

  const searchSuggestedTerm = useContext(SearchSuggestedTermContext);
  const { rooms } = useSuggestedRooms(resultCounts?.all === 0);
  const description = rooms.length
    ? `다른 낱말로 찾거나, ${getSuggestedRoomsTitle(rooms)} 이름으로 찾아보세요.`
    : NO_RESULTS_DESCRIPTION;

  return (
    <SearchEmptyState
      icon={SearchX}
      title={`‘${keyword}’에 맞는 결과가 없어요`}
      description={suggestedTab ? OTHER_TYPES_DESCRIPTION : description}
    >
      {suggestedTab && (
        <Button variant="outline" onClick={() => onOpenTab(suggestedTab.id)}>
          {suggestedTab.label} 결과 {resultCounts[suggestedTab.id]}개 보기
        </Button>
      )}
      {rooms.length > 0 && searchSuggestedTerm && (
        <ul aria-label="추천 검색어" className="flex max-w-full flex-wrap justify-center gap-2">
          {rooms.map((room) => (
            <li key={room.id} className="min-w-0">
              <Button variant="secondary" className="max-w-full" onClick={() => searchSuggestedTerm(room.name)}>
                <span className="truncate">{room.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SearchEmptyState>
  );
}
