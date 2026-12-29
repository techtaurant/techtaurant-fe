import { splitSearchMatches } from '@/views/search/lib/split-search-matches';

type Props = {
  text: string;
  keyword: string;
};

export function SearchHighlightedText({ text, keyword }: Props) {
  // 감싼 요소가 flex여도 조각 사이가 벌어지지 않게 하나로 묶는다.
  return (
    <span>
      {splitSearchMatches(text, keyword).map((part, index) =>
        part.isMatch ? (
          <mark key={index} className="text-foreground bg-transparent font-bold">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </span>
  );
}
