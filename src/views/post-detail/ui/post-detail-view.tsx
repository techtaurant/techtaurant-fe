'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { useGetPostDetail } from '@/entities/post-detail';
import { startGoogleLogin } from '@/features/auth';
import { PostDetailCommentsSection } from '@/features/post-comments';
import { PostDetailActionBar } from '@/features/post-detail-interactions';
import { highlightCode } from '@/shared/lib/markdown/highlight-code';
import { renderPostMarkdownWithSourceLines } from '@/shared/lib/markdown/render-post-markdown';
import { PageColumn } from '@/shared/ui/page-column';
import { PostContent } from '@/shared/ui/post-content';
import { useRecordPostViewOnce } from '@/views/post-detail/model/use-record-post-view-once';
import { PostDetailArticleHeader } from '@/views/post-detail/ui/post-detail-article-header';
import { PostDetailCover } from '@/views/post-detail/ui/post-detail-cover';
import { PostDetailSkeleton } from '@/views/post-detail/ui/post-detail-skeleton';
import { PostDetailToc } from '@/views/post-detail/ui/post-detail-toc';

type Props = {
  postId: string;
};

export function PostDetailView({ postId }: Props) {
  const commentsRef = useRef<HTMLElement>(null);
  const [commentFocusRequestKey, setCommentFocusRequestKey] = useState(0);
  const [isCommentsLoaded, setIsCommentsLoaded] = useState(false);
  const { data: post, isPending } = useGetPostDetail(postId);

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
    return isPending ? <PostDetailSkeleton /> : null;
  }

  const authorId = post.author.id;
  const { html, headings } = renderPostMarkdownWithSourceLines(
    post.content,
    post.attachmentPresignedUrls,
    highlightCode,
  );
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
                <PostContent content={html} />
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
