import type { UserSummaryResponse } from '@/shared/api/generated';
import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';

type Props = {
  author: UserSummaryResponse;
};

// 바로 옆에 이름이 있으므로 화면 낭독기가 같은 이름을 두 번 읽지 않게 숨긴다.
export function MessageAuthorAvatar({ author }: Props) {
  return (
    <Avatar aria-hidden className="size-9">
      <AvatarFallback>
        <span
          className={cn(
            'text-foreground flex size-full items-center justify-center rounded-full font-bold',
            getHueBackgroundClass(getHueNumber(author.id)),
          )}
        >
          {getNameInitial(author.name)}
        </span>
      </AvatarFallback>
      {author.profileImageUrl && <AvatarImage src={author.profileImageUrl} alt="" sizes="36px" />}
    </Avatar>
  );
}
