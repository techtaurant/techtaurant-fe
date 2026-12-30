import Image from 'next/image';
import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { getHueBackgroundClass } from '@/shared/lib/hue';
import type { SearchResultMark as Mark } from '@/views/search/model/summarize-search-result';

// row는 결과 줄, best는 가장 잘 맞는 결과의 카드에서 쓴다.
const MARK_SIZES = {
  row: { box: 'size-12', text: 'text-sm', icon: 'size-5', imageSizes: '48px' },
  best: { box: 'size-24', text: 'text-2xl', icon: 'size-10', imageSizes: '96px' },
};

type Props = {
  mark: Mark;
  size?: keyof typeof MARK_SIZES;
};

// 이름이 바로 옆에 있으므로 화면 낭독기에는 숨긴다.
export function SearchResultMark({ mark, size = 'row' }: Props) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const markSize = MARK_SIZES[size];

  if ('icon' in mark) {
    return (
      <span aria-hidden className={cn('bg-accent rounded-card flex items-center justify-center', markSize.box)}>
        <mark.icon className={markSize.icon} />
      </span>
    );
  }

  const { shape, imageUrl, text, hueNumber } = mark;

  return (
    <span
      aria-hidden
      className={cn(
        'relative flex items-center justify-center overflow-hidden font-bold',
        markSize.box,
        markSize.text,
        shape === 'circle' ? 'rounded-full' : 'rounded-card',
        getHueBackgroundClass(hueNumber),
      )}
    >
      {imageUrl && imageUrl !== failedImageUrl ? (
        <Image
          src={imageUrl}
          alt=""
          fill
          sizes={markSize.imageSizes}
          className="object-cover"
          onError={() => setFailedImageUrl(imageUrl)}
        />
      ) : (
        text
      )}
    </span>
  );
}
