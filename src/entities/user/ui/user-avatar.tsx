import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';

type Props = {
  name: string;
  profileImageUrl: string | null;
  userId?: string;
  className?: string;
  fallbackClassName?: string;
  unoptimized?: boolean;
};

// BE의 기존 응답은 사진이 없는 사람에게 null 대신 이 그림의 주소를 준다.
const DEFAULT_PROFILE_IMAGE_PATH = '/static/images/user-thumbnail.png';

export function UserAvatar({ className, name, profileImageUrl, userId, fallbackClassName, unoptimized }: Props) {
  const photoUrl = profileImageUrl?.trim();
  const hasPhoto = !!photoUrl && !photoUrl.endsWith(DEFAULT_PROFILE_IMAGE_PATH);
  const personColorClasses = userId && cn('text-foreground', getHueBackgroundClass(getHueNumber(userId)));

  return (
    <Avatar role="img" aria-label={name} className={cn('h-9 w-9', className)}>
      <AvatarFallback>
        <span
          className={cn(
            'flex size-full items-center justify-center rounded-full text-xs font-medium',
            personColorClasses,
            fallbackClassName,
          )}
        >
          {getNameInitial(name)}
        </span>
      </AvatarFallback>
      {/* 가장 크게 쓰는 프로필 편집 화면의 너비다. */}
      {hasPhoto && <AvatarImage src={photoUrl} alt="" sizes="96px" unoptimized={unoptimized} />}
    </Avatar>
  );
}
