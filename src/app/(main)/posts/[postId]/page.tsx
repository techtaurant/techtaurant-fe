import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { Metadata, ResolvingMetadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { fetchPostDetail } from '@/entities/post-detail';
import { getPostDetailApi } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { buildPostDetailMetadata, PostDetailView } from '@/views/post-detail';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{
    postId: string;
  }>;
};

export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const { postId } = await params;
  if (!isUuid(postId)) notFound();

  const parentOpenGraph = (await parent).openGraph;

  try {
    const response = await getPostDetailApi(postId, { cache: 'no-store' });

    return buildPostDetailMetadata(response.data, parentOpenGraph);
  } catch {
    // 비공개 글과 없는 글의 404 같은 조회 실패는 모두 글 내용을 숨기는 메타데이터로 처리한다.
    return buildPostDetailMetadata(undefined, parentOpenGraph);
  }
}

export default async function Page({ params }: Props) {
  const { postId } = await params;
  if (!isUuid(postId)) notFound();

  const queryClient = new QueryClient();
  const cookieHeader = (await cookies()).toString();

  await fetchPostDetail(queryClient, {
    postId,
    options: {
      cache: 'no-store',
      cookieHeader,
    },
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PostDetailView postId={postId} />
    </HydrationBoundary>
  );
}
