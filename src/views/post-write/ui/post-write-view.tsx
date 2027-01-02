'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { getPostPath, HOME_PATH } from '@/shared/config/navigation';
import { cn } from '@/shared/lib/cn';
import { highlightCode } from '@/shared/lib/markdown/highlight-code';
import { renderPostMarkdown } from '@/shared/lib/markdown/render-post-markdown';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';
import { buttonVariants } from '@/shared/ui/button';
import { Empty, EmptyTitle } from '@/shared/ui/empty';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { PostContent } from '@/shared/ui/post-content';
import { Spinner } from '@/shared/ui/spinner';
import { usePostAttachmentPreviews } from '@/views/post-write/model/use-post-attachment-previews';
import { usePostImageUpload } from '@/views/post-write/model/use-post-image-upload';
import { usePostWriteForm } from '@/views/post-write/model/use-post-write-form';
import { useEditPostId, useSavedDraft } from '@/views/post-write/model/use-saved-draft';
import { PostWriteCategoryField } from '@/views/post-write/ui/post-write-category-field';
import { PostWriteCreateActions } from '@/views/post-write/ui/post-write-create-actions';
import { PostWriteEditActions } from '@/views/post-write/ui/post-write-edit-actions';
import { PostWriteImageButton } from '@/views/post-write/ui/post-write-image-button';
import { PostWriteTagField } from '@/views/post-write/ui/post-write-tag-field';
import { PostWriteThumbnailField } from '@/views/post-write/ui/post-write-thumbnail-field';

const TITLE_MAX_LENGTH = 200;

export function PostWriteView() {
  const editPostId = useEditPostId();
  return <PostWriteEditor key={editPostId} editPostId={editPostId} />;
}

function EditLeaveLink({ postId, hasUnsavedChanges }: { postId?: string; hasUnsavedChanges: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const href = postId ? getPostPath(postId) : HOME_PATH;

  return (
    <>
      <Link
        href={href}
        className={buttonVariants()}
        onNavigate={(event) => {
          if (!hasUnsavedChanges) return;
          event.preventDefault();
          setOpen(true);
        }}
      >
        {postId ? '글로 돌아가기' : '홈으로 가기'}
      </Link>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>저장하지 않은 내용을 버리고 나갈까요?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>계속 머무르기</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => router.push(href)}>
              나가기
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function PostWriteEditor({ editPostId }: { editPostId?: string }) {
  const source = useSavedDraft(editPostId);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const {
    categoryPath,
    content,
    handleCategoryPathChange,
    handleContentChange,
    handleDraftSaveClick,
    handlePostEditClick,
    handlePublishClick,
    handleTagsChange,
    handleThumbnailChange,
    handleTitleChange,
    hasUnsavedChanges,
    isDraftSaving,
    isEditMode,
    isPostEditing,
    lastSavedAt,
    openDraftList,
    tags,
    thumbnailAttachmentId,
    title,
  } = usePostWriteForm({ categoryRef, contentRef, titleRef }, source);

  const { editBlock, refetch, isFetching } = source;
  const { attachmentPreviewUrls, thumbnailUrl } = usePostAttachmentPreviews({
    content: editBlock ? '' : content,
    thumbnailAttachmentId: editBlock ? '' : thumbnailAttachmentId,
    savedAttachmentUrls: source.savedDraft?.attachmentPresignedUrls,
  });
  const { handleImageSelect, isUploading } = usePostImageUpload({
    content,
    contentRef,
    onContentChange: handleContentChange,
  });

  if (editBlock) {
    const returnPostId = editBlock === 'forbidden' ? editPostId : undefined;
    return (
      <Empty>
        {editBlock === 'loading' && <Spinner aria-label="글을 불러오는 중" />}
        {editBlock === 'failed' && (
          <div>
            <LoadErrorState title="글을 불러오지 못했어요." onRetry={refetch} retryDisabled={isFetching} />
          </div>
        )}
        {editBlock === 'forbidden' && <EmptyTitle>이 글을 고칠 수 없어요</EmptyTitle>}
        {editBlock === 'missing' && <EmptyTitle>고칠 글을 찾을 수 없어요</EmptyTitle>}
        <EditLeaveLink key={returnPostId} postId={returnPostId} hasUnsavedChanges={hasUnsavedChanges} />
      </Empty>
    );
  }

  const handleExitClick = () => {
    if (isEditMode) {
      router.back();
      return;
    }

    window.location.replace(HOME_PATH);
  };

  const { html } = renderPostMarkdown(content, attachmentPreviewUrls, highlightCode);

  return (
    <div className={cn('grid h-dvh min-w-90 grid-cols-1 grid-rows-[minmax(0,1fr)_auto]', 'xl:grid-cols-2')}>
      {/* xl 미만에서는 작성창과 미리보기가 한 스크롤 영역에 이어지고, xl 이상에서는 contents로 풀려 각각 독립 컬럼이 됩니다. */}
      <div className={cn('min-h-0 overflow-y-auto', 'xl:contents')}>
        <div
          className={cn(
            'bg-background min-w-0 px-8 pt-8 pb-16',
            'xl:col-start-1 xl:row-start-1 xl:min-h-0 xl:overflow-y-auto',
          )}
        >
          <input
            ref={titleRef}
            className={cn(
              'text-foreground w-full border-0 bg-transparent p-0 text-3xl font-semibold tracking-tight transition-colors duration-200',
              'placeholder:text-muted-foreground focus:outline-none',
            )}
            maxLength={TITLE_MAX_LENGTH}
            onChange={(event) => handleTitleChange(event.target.value)}
            placeholder="제목을 입력해주세요"
            type="text"
            value={title}
          />

          <div className="bg-foreground/80 mt-4 h-1.5 w-16" />

          <div className="mt-6 flex flex-col gap-5">
            <PostWriteCategoryField
              categoryPath={categoryPath}
              inputRef={categoryRef}
              onCategoryPathChange={handleCategoryPathChange}
            />
            <PostWriteTagField onTagsChange={handleTagsChange} tags={tags} />
            <div className="flex flex-wrap items-center gap-3">
              <PostWriteImageButton isUploading={isUploading} onImageSelect={handleImageSelect} />
              <PostWriteThumbnailField onThumbnailChange={handleThumbnailChange} thumbnailUrl={thumbnailUrl} />
            </div>
          </div>

          <textarea
            ref={contentRef}
            className={cn(
              'text-foreground mt-6 field-sizing-content min-h-100 w-full resize-none overflow-hidden border-0 bg-transparent px-0 pt-2 font-mono text-base/8',
              'placeholder:text-muted-foreground focus:outline-none',
            )}
            onChange={(event) => handleContentChange(event.target.value)}
            placeholder="내용을 입력해주세요"
            value={content}
          />
        </div>

        {/* xl 이상에서는 하단바 행까지 걸쳐 오른쪽 전체를 미리보기가 차지합니다. */}
        <div
          className={cn(
            'bg-post-write-preview-surface min-h-[50dvh] min-w-0 px-8 pt-8 pb-16',
            'xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:min-h-0 xl:overflow-y-auto',
          )}
        >
          <PostContent content={html} />
        </div>
      </div>

      <div
        className={cn(
          'border-border bg-background shadow-floating-top min-w-0 border-t px-8 py-3',
          'xl:col-start-1 xl:row-start-2',
        )}
      >
        {isEditMode ? (
          <PostWriteEditActions
            isPostEditing={isPostEditing}
            onExitClick={handleExitClick}
            onPostEditClick={handlePostEditClick}
          />
        ) : (
          <PostWriteCreateActions
            isDraftSaving={isDraftSaving}
            lastSavedAt={lastSavedAt}
            onDraftListOpenClick={openDraftList}
            onDraftSaveClick={handleDraftSaveClick}
            onExitClick={handleExitClick}
            onPublishClick={handlePublishClick}
          />
        )}
      </div>
    </div>
  );
}
