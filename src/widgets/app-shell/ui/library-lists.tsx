import { Hash } from 'lucide-react';
import Link from 'next/link';

import { RoomColorSquare } from '@/entities/room';
import type { JoinedRoomResponse } from '@/shared/api/generated';
import { getRoomPath, ROOMS_PATH } from '@/shared/config/navigation';
import { Badge } from '@/shared/ui/badge';
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from '@/shared/ui/sidebar';

const TITLE = '참여한 방';
const EMPTY = '참여한 방이 없어요';
const EXPLORE = '방 둘러보기';

const getRoomLabel = (name: string, count: number) => {
  if (count === 0) return name;
  return count >= 100 ? `${name} 100개 이상 안 읽음` : `${name} ${count}개 안 읽음`;
};

type Props = {
  pathname: string;
  rooms?: JoinedRoomResponse[];
};

export function LibraryLists({ pathname, rooms }: Props) {
  return (
    <div className="flex min-h-16 flex-1 flex-col">
      <SidebarSeparator />
      <nav aria-label={TITLE} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <SidebarGroup>
          <SidebarGroupLabel>{TITLE}</SidebarGroupLabel>
          {rooms?.length === 0 && (
            <div className="text-muted-foreground px-2 text-sm">
              <p>{EMPTY}</p>
              <Link href={ROOMS_PATH} className="text-foreground underline">
                {EXPLORE}
              </Link>
            </div>
          )}
          <SidebarMenu>
            {rooms?.map(({ id, name, unreadCount }) => {
              const href = getRoomPath(id);
              const isActive = pathname === href;
              return (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton
                    size="lg"
                    isActive={isActive}
                    render={
                      <Link
                        href={href}
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={getRoomLabel(name, unreadCount)}
                      />
                    }
                  >
                    <RoomColorSquare roomId={id}>
                      <Hash />
                    </RoomColorSquare>
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    {unreadCount > 0 && <Badge variant="secondary">{unreadCount >= 100 ? '99+' : unreadCount}</Badge>}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </nav>
    </div>
  );
}
