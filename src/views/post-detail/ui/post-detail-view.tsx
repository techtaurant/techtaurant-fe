'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { useGetPostDetail } from '@/entities/post-detail';
import { startGoogleLogin } from '@/features/auth';
import { PostDetailCommentsSection } from '@/features/post-comments';
import { PostDetailActionBar } from '@/features/post-detail-interactions';
import { highlightCode } from '@/shared/lib/markdown/highlight-code';
import { renderPostMarkdownWithSourceLines } from '@/shared/lib/markdown/render-post-markdown';
import { PostContent } from '@/shared/ui/post-content';
import { useRecordPostViewOnce } from '@/views/post-detail/model/use-record-post-view-once';
import { PostDetailArticleHeader } from '@/views/post-detail/ui/post-detail-article-header';
import { PostDetailContainer } from '@/views/post-detail/ui/post-detail-container';
import { PostDetailToc } from '@/views/post-detail/ui/post-detail-toc';

type Props = {
  postId: string;
};

export function PostDetailView({ postId }: Props) {
  const commentsRef = useRef<HTMLElement>(null);
  const [commentFocusRequestKey, setCommentFocusRequestKey] = useState(0);
  const [isCommentsLoaded, setIsCommentsLoaded] = useState(false);
  const { data: post } = useGetPostDetail(postId);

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
    return null;
  }

  const authorId = post.author.id;
  const { html, headings } = renderPostMarkdownWithSourceLines(
    post.content,
    post.attachmentPresignedUrls,
    highlightCode,
  );

  return (
    <PostDetailContainer>
      <article>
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
        <div className="relative">
          <PostContent content={html} className="mb-12" />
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
      </article>
    </PostDetailContainer>
  );
}
