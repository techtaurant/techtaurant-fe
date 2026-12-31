import { CategoryBreadcrumb } from '@/entities/category';
import type { PostDetailResponse } from '@/shared/api/generated';
import { getOrganizationPath, getProfilePath } from '@/shared/config/navigation';
import { PostDetailByline } from '@/views/post-detail/ui/post-detail-byline';

export function PostDetailHeader({ post }: { post: PostDetailResponse }) {
  const { author, organization } = post;
  const owner = organization
    ? { label: organization.name, href: getOrganizationPath(organization.id) }
    : { label: `${author.name} 블로그`, href: getProfilePath(author.id) };

  return (
    <header className="mb-8 flex flex-col gap-4">
      <CategoryBreadcrumb owner={owner} categoryPath={post.category?.path ?? ''} />
      <h1
        id="post-title"
        className="text-post-title-mobile text-foreground md:text-post-title text-balance wrap-anywhere"
      >
        {post.title}
      </h1>
      <PostDetailByline post={post} />
    </header>
  );
}
