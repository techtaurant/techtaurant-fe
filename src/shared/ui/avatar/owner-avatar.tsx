import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar/avatar';

export type OwnerAvatarProps = { id: string; name: string; imageUrl: string | null };

// 이름이 바로 옆에 있으므로 화면 낭독기에는 숨긴다.
export function OwnerAvatar({ id, name, imageUrl }: OwnerAvatarProps) {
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
