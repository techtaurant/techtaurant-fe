'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { useGetPostDetail } from '@/entities/post-detail';
import { startGoogleLogin } from '@/entities/user';
import { PostDetailCommentsSection } from '@/features/post-comments';
import { PostDetailActionBar } from '@/features/post-detail-interactions';
import { PostLineLayer } from '@/features/post-line-comments';
import { ApiError } from '@/shared/api/api-error';
import { highlightCode } from '@/shared/lib/markdown/highlight-code';
import { renderPostMarkdownWithSourceLines } from '@/shared/lib/markdown/render-post-markdown';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { PageColumn } from '@/shared/ui/page-column';
import { useRecordPostViewOnce } from '@/views/post-detail/model/use-record-post-view-once';
import { useStableAttachmentUrls } from '@/views/post-detail/model/use-stable-attachment-urls';
import { PostDetailArticleHeader } from '@/views/post-detail/ui/post-detail-article-header';
import { PostDetailCover } from '@/views/post-detail/ui/post-detail-cover';
import { PostDetailSkeleton } from '@/views/post-detail/ui/post-detail-skeleton';
import { PostDetailToc } from '@/views/post-detail/ui/post-detail-toc';
import { PostDeleted, PostNotFound } from '@/views/post-detail/ui/post-detail-unavailable';

const LOAD_ERROR_TITLE = '글을 불러오지 못했어요';

type Props = {
  postId: string;
};

export function PostDetailView({ postId }: Props) {
  const commentsRef = useRef<HTMLElement>(null);
  const [commentFocusRequestKey, setCommentFocusRequestKey] = useState(0);
  const [isCommentsLoaded, setIsCommentsLoaded] = useState(false);
  const { data: post, error, isPending, refetch } = useGetPostDetail(postId);
  const contentAttachmentUrls = useStableAttachmentUrls(post);
  // 다시 읽기 시작하면 조회의 error가 비워진다. 누른 "다시 시도"가 사라져 포커스를 잃지 않게 마지막 실패를 계속 보인다.
  const [lastError, setLastError] = useState(error);
  if (error && error !== lastError) setLastError(error);

  const target = useSearchParams().get('target');

  useRecordPostViewOnce({
    enabled: Boolean(post),
    postId,
  });

  useEffect(() => {
    if (!isCommentsLoaded || target !== 'comment') return;

    const frameId = requestAnimationFrame(() => {
      const comments = commentsRef.current;
      if (!comments) return;

      comments.scrollIntoView({ block: 'start' });

      const url = new URL(window.location.href);
      url.searchParams.delete('target');
      window.history.replaceState(null, '', url);
    });

    return () => cancelAnimationFrame(frameId);
  }, [isCommentsLoaded, postId, target]);

  const handleCommentsLoaded = () => {
    setIsCommentsLoaded(true);
  };

  const handleCommentButtonClick = () => {
    setCommentFocusRequestKey((currentKey) => currentKey + 1);
  };

  if (!post) {
    if (isPending && !lastError) return <PostDetailSkeleton />;

    const httpStatus = lastError instanceof ApiError ? lastError.httpStatus : undefined;
    if (httpStatus === 404) return <PostNotFound />;
    if (httpStatus === 410) return <PostDeleted />;

    return (
      <PageColumn className="flex-1">
        <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={refetch} />
      </PageColumn>
    );
  }

  const authorId = post.author.id;
  const { html, headings } = renderPostMarkdownWithSourceLines(post.content, contentAttachmentUrls, highlightCode);
  const coverImageUrl = post.attachmentPresignedUrls.find(
    ({ attachmentId }) => attachmentId === post.thumbnailAttachmentId,
  )?.presignedUrl;

  return (
    <div className="flex w-full flex-col">
      <PostDetailCover owner={post.organization ?? post.author} imageUrl={coverImageUrl} />
      <article aria-labelledby="post-title" className="@container/article w-full min-w-0">
        <PageColumn inset="gutter">
          <PostDetailArticleHeader
            authorId={authorId}
            authorName={post.author.name}
            category={post.category}
            createdAt={post.createdAt}
            postId={postId}
            profileImageUrl={post.author.profileImageUrl}
            status={post.status}
            tags={post.tags}
            title={post.title}
            updatedAt={post.updatedAt}
          />
          <div className="relative flex flex-col gap-12 pb-8 md:pb-12">
            <div className="flex flex-col gap-5">
              <PostDetailActionBar
                authorId={authorId}
                commentCount={post.commentCount}
                isRead={post.isRead}
                likeCount={post.likeCount}
                likeStatus={post.likeStatus}
                onRequireLogin={startGoogleLogin}
                viewCount={post.viewCount}
                onCommentClick={handleCommentButtonClick}
                postId={postId}
              />
              <div data-testid="post-body">
                <PostLineLayer content={html} postId={postId} postUpdatedAt={post.updatedAt} />
              </div>
            </div>
            <PostDetailCommentsSection
              ref={commentsRef}
              commentCount={post.commentCount}
              focusRequestKey={commentFocusRequestKey}
              onCommentsLoaded={handleCommentsLoaded}
              onRequireLogin={startGoogleLogin}
              postAuthorId={authorId}
              postId={postId}
            />
            <PostDetailToc headings={headings} />
          </div>
        </PageColumn>
      </article>
    </div>
  );
}
