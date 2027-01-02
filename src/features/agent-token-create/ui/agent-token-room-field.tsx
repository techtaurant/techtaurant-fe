import { useState } from 'react';

import { useGetRooms } from '@/entities/room';
import type { RoomResponse } from '@/shared/api/generated';
import { cn } from '@/shared/lib/cn';
import { useDebouncedValue } from '@/shared/lib/use-debounced-value';
import { Button } from '@/shared/ui/button';
import { FieldDescription, FieldLegend, FieldSet } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

const ROOM_LABEL = '쓸 수 있는 방';
const ROOM_HINT = '고르지 않으면 모든 방에 쓸 수 있어요.';
const SEARCH_LABEL = '방 이름으로 찾기';
const MORE_LABEL = '방 더 보기';
const EMPTY = '맞는 방이 없어요.';
const LOADING = '방을 불러오는 중';
const LOAD_ERROR = '방을 불러오지 못했어요.';
const SEARCH_DELAY_MS = 300;
const IME_PROCESSING_KEY_CODE = 229;

type Props = {
  selected: RoomResponse[];
  onChange: (rooms: RoomResponse[]) => void;
};

export function AgentTokenRoomField({ selected, onChange }: Props) {
  const [search, setSearch] = useState('');
  const trimmed = search.trim();
  const debounced = useDebouncedValue({ value: trimmed, delayMs: trimmed ? SEARCH_DELAY_MS : 0 });
  const keyword = trimmed ? debounced : '';
  const query = useGetRooms({ enabled: trimmed === keyword, params: { keyword: keyword || undefined, size: 10 } });
  const results = query.data ?? [];
  const resultIds = new Set(results.map((room) => room.id));
  const rooms = [...selected.filter((room) => !resultIds.has(room.id)), ...results];
  const isUpdating = query.isPlaceholderData || trimmed !== keyword;
  // 실패한 검색을 다시 시도하면 이전 검색 결과가 임시로 보일 수 있다.
  const showLoadError = query.isError || (query.isFetched && (!query.data || query.isPlaceholderData));

  function loadMore() {
    if (!query.isFetching && !isUpdating) query.fetchNextPage({ cancelRefetch: false });
  }

  return (
    <FieldSet className="min-w-0">
      <FieldLegend variant="label">{ROOM_LABEL} (선택)</FieldLegend>
      <FieldDescription>{ROOM_HINT}</FieldDescription>
      <Input
        type="search"
        className="h-11"
        aria-label={SEARCH_LABEL}
        placeholder={SEARCH_LABEL}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === IME_PROCESSING_KEY_CODE) return;
          if (event.key === 'Enter') event.preventDefault();
        }}
      />
      <div className={cn('rounded-card bg-card p-3 transition-opacity', isUpdating && 'opacity-60')}>
        <ToggleGroup
          multiple
          variant="chip"
          size="chip"
          aria-label={ROOM_LABEL}
          className="max-w-full flex-wrap"
          value={selected.map((room) => room.id)}
          onValueChange={(ids) => onChange(rooms.filter((room) => ids.includes(room.id)))}
        >
          {rooms.map(({ id, name }) => (
            <ToggleGroupItem key={id} value={id} className="min-h-11 max-w-full">
              <span className="truncate">#{name}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {query.hasNextPage && !showLoadError && (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={query.isFetching || isUpdating}
            focusableWhenDisabled
            onClick={loadMore}
          >
            {MORE_LABEL}
          </Button>
        )}
        {showLoadError && (
          <LoadErrorState
            title={LOAD_ERROR}
            onRetry={query.isFetchNextPageError ? loadMore : () => query.refetch()}
            retryDisabled={query.isFetching}
          />
        )}
        {query.isPending && !showLoadError && <Skeleton role="status" aria-label={LOADING} className="h-11" />}
        {query.isSuccess && !isUpdating && !results.length && <FieldDescription>{EMPTY}</FieldDescription>}
      </div>
    </FieldSet>
  );
}
