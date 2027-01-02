import type { PostListTagResponse } from '@/shared/api/generated';

const VISIBLE_TAG_COUNT = 4;
const TAG_CLASS =
  'bg-muted/85 hover:bg-muted/30 rounded-sm px-1 py-0.5 text-xs font-semibold text-blue-500 transition-colors duration-200 hover:text-blue-400 md:px-1.5';

type Props = {
  tags: PostListTagResponse[];
};

export function PostTagList({ tags }: Props) {
  if (tags.length <= 0) {
    return null;
  }

  const visibleTags = tags.slice(0, VISIBLE_TAG_COUNT);
  const hiddenTagCount = tags.length - visibleTags.length;

  return (
    <ul className="flex flex-wrap items-center gap-1.5 md:gap-2">
      {visibleTags.map((tag) => (
        <li key={tag.id} className={TAG_CLASS}>
          #{tag.name}
        </li>
      ))}
      {hiddenTagCount > 0 && <li className={TAG_CLASS}>+{hiddenTagCount}</li>}
    </ul>
  );
}
