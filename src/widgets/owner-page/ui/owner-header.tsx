import type { ReactNode } from 'react';

import { OwnerAvatar, type OwnerAvatarProps } from '@/shared/ui/avatar';

type Props = {
  name: ReactNode;
  badge?: ReactNode;
  caption: ReactNode;
  avatar: OwnerAvatarProps;
  children: ReactNode;
};

export function OwnerHeader({ name, badge, caption, avatar, children }: Props) {
  return (
    <header className="px-page-gutter flex flex-col gap-4 pt-6 pb-4 md:px-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 text-2xl font-bold wrap-break-word break-keep">{name}</h1>
            {badge}
          </div>
          <p className="text-muted-foreground text-sm">{caption}</p>
        </div>
        <OwnerAvatar {...avatar} />
      </div>
      {children}
    </header>
  );
}
