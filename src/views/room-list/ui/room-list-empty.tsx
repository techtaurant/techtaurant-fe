import { MessagesSquare, SearchX } from 'lucide-react';

import { Button } from '@/shared/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { ROOM_LIST_GUIDE } from '@/views/room-list/config/constants';

const NO_ROOM_TITLE = '아직 방이 없어요';
const NO_MATCH_DESCRIPTION = '방은 글의 태그로 만들어져요. 다른 이름이나 태그로 찾아보세요.';
const CLEAR_SEARCH_LABEL = '검색 지우기';

type Props = {
  keyword: string;
  onClearSearch: () => void;
};

export function RoomListEmpty({ keyword, onClearSearch }: Props) {
  const Icon = keyword ? SearchX : MessagesSquare;

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <Icon aria-hidden className="text-muted-foreground size-12" />
        </EmptyMedia>
        <EmptyTitle>{keyword ? `‘${keyword}’에 맞는 방이 없어요` : NO_ROOM_TITLE}</EmptyTitle>
        <EmptyDescription>{keyword ? NO_MATCH_DESCRIPTION : ROOM_LIST_GUIDE}</EmptyDescription>
      </EmptyHeader>
      {keyword && (
        <EmptyContent>
          <Button variant="outline" onClick={onClearSearch}>
            {CLEAR_SEARCH_LABEL}
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}
