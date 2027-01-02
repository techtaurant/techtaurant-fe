import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

import { getPostDetailQueryKey } from '@/entities/post-detail';
import { getMeQueryKey, getUserFollowingsQueryKey } from '@/entities/user';
import type { PostDetailResponse } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { createPostDetail } from '@/views/post-detail/tests/create-post-detail';
import { PostDetailView } from '@/views/post-detail/ui/post-detail-view';

jest.mock('next/navigation', () => ({ useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));
jest.mock('@/features/post-comments', () => ({ PostDetailCommentsSection: () => null }));
jest.mock('@/features/post-line-comments', () => ({ PostLineLayer: () => null }));
jest.mock('@/views/post-detail/model/use-record-post-view-once', () => ({ useRecordPostViewOnce: jest.fn() }));

export function renderPostHeader(overrides: Partial<PostDetailResponse> = {}, viewerId = 'reader') {
  stubViewportWidth(360);
  const post = createPostDetail(overrides);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(getPostDetailQueryKey(post.id), { data: post });
  client.setQueryData(getMeQueryKey(), { data: { id: viewerId } });
  client.setQueryData(getUserFollowingsQueryKey(viewerId), { data: [] });

  render(
    <QueryClientProvider client={client}>
      <PostDetailView postId={post.id} />
    </QueryClientProvider>,
  );

  return screen.getByRole('article', { name: post.title });
}
