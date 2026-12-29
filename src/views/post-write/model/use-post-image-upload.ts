'use client';

import type { RefObject } from 'react';

import { usePostAttachmentUpload } from '@/views/post-write/model/use-post-attachment-upload';

const buildImageMarkdown = (fileName: string, attachmentId: string) => {
  return `![${fileName}](${attachmentId})`;
};

const insertAtCursor = (content: string, insertion: string, selectionStart: number, selectionEnd: number) => {
  const before = content.slice(0, selectionStart);
  const after = content.slice(selectionEnd);
  const leadingBreak = before && !before.endsWith('\n') ? '\n' : '';

  return `${before}${leadingBreak}${insertion}\n${after}`;
};

type Params = Parameters<typeof usePostAttachmentUpload>[0] & {
  contentRef: RefObject<HTMLTextAreaElement | null>;
};

export const usePostImageUpload = ({ contentRef, editingPostRef, updateDraft }: Params) => {
  const { isUploading, uploadImage } = usePostAttachmentUpload({ editingPostRef, updateDraft });

  const handleImageSelect = (file: File) => {
    const { content } = editingPostRef.current.draft;
    const { selectionEnd, selectionStart } = contentRef.current ?? {
      selectionEnd: content.length,
      selectionStart: content.length,
    };

    uploadImage(file, (attachmentId, draft) => {
      const imageMarkdown = buildImageMarkdown(file.name, attachmentId);
      const insertEnd = draft.content === content ? selectionEnd : selectionStart;
      return { content: insertAtCursor(draft.content, imageMarkdown, selectionStart, insertEnd) };
    });
  };

  return { handleImageSelect, isUploading };
};
