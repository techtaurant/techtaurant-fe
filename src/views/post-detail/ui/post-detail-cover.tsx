import Image from 'next/image';

import { cn } from '@/shared/lib/cn';
import { getNameInitial } from '@/shared/lib/get-name-initial';
import { getHueGradientStartClass, getHueNumber } from '@/shared/lib/hue';
import { PageColumn } from '@/shared/ui/page-column';

type Props = {
  owner?: { id: string; name: string };
  imageUrl?: string;
};

const COVER_FRAME_CLASS = 'md:rounded-t-card h-32 md:h-40';

// 장식이다. 주인의 이름은 바로 아래 글 머리에 있으므로 화면 낭독기에서는 숨긴다.
export function PostDetailCover({ owner, imageUrl }: Props) {
  if (imageUrl) {
    return (
      <div aria-hidden data-testid="post-cover" className={cn('bg-muted relative overflow-hidden', COVER_FRAME_CLASS)}>
        <Image src={imageUrl} alt="" fill sizes="100vw" className="object-cover" />
      </div>
    );
  }

  return (
    <div
      aria-hidden
      data-testid="post-cover"
      className={cn(
        'to-background bg-linear-to-b',
        COVER_FRAME_CLASS,
        owner ? getHueGradientStartClass(getHueNumber(owner.id)) : 'from-muted',
      )}
    >
      {owner && (
        <PageColumn>
          <span className="text-foreground text-5xl">{getNameInitial(owner.name)}</span>
        </PageColumn>
      )}
    </div>
  );
}
