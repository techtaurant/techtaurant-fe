import Image from 'next/image';
import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { getHueBackgroundClass } from '@/shared/lib/hue';
import type { SearchResultMark as Mark } from '@/views/search/model/summarize-search-result';

type Props = {
  mark: Mark;
};

// 이름이 바로 옆에 있으므로 화면 낭독기에는 숨긴다.
export function SearchResultMark({ mark }: Props) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  if ('icon' in mark) {
    return (
      <span aria-hidden className="bg-accent rounded-card flex size-12 items-center justify-center">
        <mark.icon className="size-5" />
      </span>
    );
  }

  const { shape, imageUrl, text, hueNumber } = mark;

  return (
    <span
      aria-hidden
      className={cn(
        'relative flex size-12 items-center justify-center overflow-hidden text-sm font-bold',
        shape === 'circle' ? 'rounded-full' : 'rounded-card',
        getHueBackgroundClass(hueNumber),
      )}
    >
      {imageUrl && imageUrl !== failedImageUrl ? (
        <Image
          src={imageUrl}
          alt=""
          fill
          sizes="48px"
          className="object-cover"
          onError={() => setFailedImageUrl(imageUrl)}
        />
      ) : (
        text
      )}
    </span>
  );
}
