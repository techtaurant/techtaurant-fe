'use client';

import { useRef, useState } from 'react';

import { useGetUserFollowCounts, useGetUserFollowers, useGetUserFollowings } from '@/entities/user';
import { useIsMobile } from '@/shared/lib/use-is-mobile';
import { Dialog, DialogContent, DialogTitle } from '@/shared/ui/dialog';
import { Drawer, DrawerContent, DrawerTitle } from '@/shared/ui/drawer';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { UserFollowList } from '@/views/user-detail/ui/user-follow-list';

const DIALOG_TITLE = '팔로우';

type Props = {
  userId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function UserFollowDialog({ userId, open, onOpenChange }: Props) {
  const isMobile = useIsMobile();
  const followTabs = <UserFollowTabs userId={userId} onUserClick={() => onOpenChange(false)} />;

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent>
          <div className="pb-safe-area flex min-h-0 flex-col gap-2 px-4 pt-4">
            <DrawerTitle>{DIALOG_TITLE}</DrawerTitle>
            {followTabs}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-dvh flex-col sm:max-w-130">
        <DialogTitle>{DIALOG_TITLE}</DialogTitle>
        {followTabs}
      </DialogContent>
    </Dialog>
  );
}

type UserFollowTabsProps = {
  userId: string;
  onUserClick: () => void;
};

function UserFollowTabs({ userId, onUserClick }: UserFollowTabsProps) {
  const [activeTab, setActiveTab] = useState('followers');
  const panelRef = useRef<HTMLDivElement>(null);
  const { data: counts } = useGetUserFollowCounts(userId);
  const followers = useGetUserFollowers({ userId, enabled: activeTab === 'followers' });
  const followings = useGetUserFollowings({ userId, enabled: activeTab === 'followings' });
  const tabs = [
    {
      value: 'followers',
      label: '팔로워',
      count: counts?.followerCount,
      query: followers,
      emptyMessage: '팔로워가 없습니다.',
    },
    {
      value: 'followings',
      label: '팔로잉',
      count: counts?.followingCount,
      query: followings,
      emptyMessage: '팔로잉이 없습니다.',
    },
  ];

  // 다시 읽는 동안 누른 "다시 시도"가 사라진다. 포커스가 창 밖으로 나가지 않게 목록 자리로 옮긴다.
  const retry = (refetch: () => void) => {
    panelRef.current?.focus();
    refetch();
  };

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="min-h-0">
      <div className="border-border border-b">
        <TabsList aria-label="팔로우 목록 선택" className="w-full group-data-horizontal/tabs:h-auto">
          {tabs.map(({ value, label, count }) => (
            <TabsTrigger key={value} value={value} className="h-11">
              {count === undefined ? label : `${label} ${count.toLocaleString('ko-KR')}`}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {tabs.map(({ value, query, emptyMessage }) => (
        <TabsContent
          key={value}
          // 두 목록에 함께 걸면, 닫히는 목록이 나중에 사라지면서 ref를 비운다.
          ref={value === activeTab ? panelRef : undefined}
          value={value}
          className="h-100 min-h-0 flex-initial overflow-y-auto"
        >
          <UserFollowList
            users={query.data ?? []}
            isPending={query.isPending}
            isError={query.isLoadingError}
            emptyMessage={emptyMessage}
            onRetry={() => retry(query.refetch)}
            onUserClick={onUserClick}
          />
        </TabsContent>
      ))}
    </Tabs>
  );
}
