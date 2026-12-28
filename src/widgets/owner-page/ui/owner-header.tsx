import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';

type OwnerAvatarProps = { id: string; name: string; imageUrl: string | null };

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

// 이름이 바로 옆에 있으므로 화면 낭독기에는 숨긴다.
function OwnerAvatar({ id, name, imageUrl }: OwnerAvatarProps) {
  return (
    <Avatar aria-hidden className="size-20">
      <AvatarFallback>
        <span
          className={cn(
            'text-foreground flex size-full items-center justify-center rounded-full text-2xl font-bold',
            getHueBackgroundClass(getHueNumber(id)),
          )}
        >
          {getNameInitial(name)}
        </span>
      </AvatarFallback>
      {imageUrl && <AvatarImage src={imageUrl} alt="" sizes="80px" />}
    </Avatar>
  );
}
