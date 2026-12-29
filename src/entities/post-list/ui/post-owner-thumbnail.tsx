import Image from 'next/image';

import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueBackgroundClass, getHueNumber } from '@/shared/lib/hue';

type Props = {
  owner: { id: string; name: string };
  imageUrl: string | null;
};

// 높이는 옆 글 블록에 맞춰 늘어난다. 주인의 이름이 같은 줄에 있으므로 화면 낭독기에는 숨긴다.
export function PostOwnerThumbnail({ owner, imageUrl }: Props) {
  return (
    <span
      aria-hidden
      data-testid="post-thumbnail"
      className={cn(
        'text-foreground relative flex w-28 shrink-0 items-center justify-center self-stretch overflow-hidden rounded-lg text-lg font-bold md:w-44 md:text-3xl',
        imageUrl ? 'bg-muted' : getHueBackgroundClass(getHueNumber(owner.id)),
      )}
    >
      {imageUrl ? (
        <Image src={imageUrl} alt="" fill sizes="(min-width: 768px) 176px, 112px" className="object-cover" />
      ) : (
        getNameInitial(owner.name)
      )}
    </span>
  );
}
