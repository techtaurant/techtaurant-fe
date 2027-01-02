import { Hash } from 'lucide-react';
import Link from 'next/link';

import { useGetMyOrganizationFollows } from '@/entities/organization';
import { RoomColorSquare } from '@/entities/room';
import type { JoinedRoomResponse, PostOrganizationResponse } from '@/shared/api/generated';
import { getOrganizationPath, getRoomPath, ROOMS_PATH } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { AvatarImage } from '@/shared/ui/avatar';
import { Badge } from '@/shared/ui/badge';
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from '@/shared/ui/sidebar';

const ROOMS = '참여한 방';
const ORGANIZATIONS = '팔로우한 조직';
const EMPTY = '참여한 방이 없어요';
const EXPLORE = '방 둘러보기';

const getRoomLabel = (name: string, count: number) => {
  if (count === 0) return name;
  return count >= 100 ? `${name} 100개 이상 안 읽음` : `${name} ${count}개 안 읽음`;
};

type Props = {
  pathname: string;
  rooms: JoinedRoomResponse[] | null | undefined;
};

export function LibraryLists({ pathname, rooms }: Props) {
  const { data, error } = useGetMyOrganizationFollows();
  const organizations = error?.httpStatus === 401 ? [] : (data ?? []);
  if (rooms === null && organizations.length === 0) return null;

  return (
    <div className="flex min-h-16 flex-1 flex-col">
      <SidebarSeparator />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <JoinedRooms rooms={rooms} pathname={pathname} />
        {organizations.length > 0 && (
          <nav aria-label={ORGANIZATIONS}>
            <SidebarGroup>
              <SidebarGroupLabel>{ORGANIZATIONS}</SidebarGroupLabel>
              <SidebarMenu>
                {organizations.map((organization) => (
                  <OrganizationRow key={organization.id} organization={organization} pathname={pathname} />
                ))}
              </SidebarMenu>
            </SidebarGroup>
          </nav>
        )}
      </div>
    </div>
  );
}

function JoinedRooms({ pathname, rooms }: Props) {
  return (
    rooms !== null && (
      <nav aria-label={ROOMS}>
        <SidebarGroup>
          <SidebarGroupLabel>{ROOMS}</SidebarGroupLabel>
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
    )
  );
}

function OrganizationRow({ organization, pathname }: { organization: PostOrganizationResponse; pathname: string }) {
  const { id, name, logoUrl } = organization;
  const href = getOrganizationPath(id);
  const isActive = pathname === href;
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="lg"
        isActive={isActive}
        render={<Link href={href} aria-current={isActive ? 'page' : undefined} />}
      >
        <span
          aria-hidden
          className={cn(
            'text-foreground relative flex size-10 shrink-0 items-center justify-center rounded-md text-xs font-bold',
            getHueBackgroundClass(getHueNumber(id)),
          )}
        >
          {getNameInitial(name)}
          {logoUrl && <AvatarImage src={logoUrl} alt="" sizes="40px" shape="square" />}
        </span>
        <span className="min-w-0 flex-1 truncate">{name}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
