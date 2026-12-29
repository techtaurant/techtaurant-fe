import { PostTagFilter, PostUserSearchFilter } from '@/features/post-list-filter';
import { cn } from '@/shared/lib/cn';

export function PostListSidebar() {
  return (
    <aside
      className={cn(
        'border-border hidden min-h-[calc(100dvh-var(--app-header-height)-4rem)] w-64 shrink-0 border-r pr-5',
        'lg:block',
      )}
    >
      <div className="scrollbar-hidden top-below-app-header sticky max-h-[calc(100dvh-var(--app-header-height)-1rem)] space-y-7 overflow-y-auto overscroll-contain pr-2 pb-6 [overflow-anchor:none]">
        <PostUserSearchFilter />
        <PostTagFilter />
      </div>
    </aside>
  );
}
