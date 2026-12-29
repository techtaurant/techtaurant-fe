import Link from 'next/link';

import { RoomColorSquare } from '@/entities/room';
import type { RoomResponse } from '@/shared/api/generated';
import { getRoomPath } from '@/shared/config/navigation';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/shared/ui/item';

type Props = {
  room: RoomResponse;
};

export function RoomListRow({ room: { id, name, memberCount } }: Props) {
  return (
    <Item size="sm" render={<Link href={getRoomPath(id)} />}>
      <ItemMedia>
        <RoomColorSquare roomId={id}>{getNameInitial(name)}</RoomColorSquare>
      </ItemMedia>
      <ItemContent>
        <ItemTitle>#{name}</ItemTitle>
        <ItemDescription>참여 {memberCount.toLocaleString('ko-KR')}명</ItemDescription>
      </ItemContent>
    </Item>
  );
}
