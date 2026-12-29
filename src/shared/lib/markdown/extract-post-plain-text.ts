import sanitizeHtml from 'sanitize-html';

import type { PostDetailAttachmentPresignedUrlResponse } from '@/shared/api/generated';
import { renderPostMarkdown } from '@/shared/lib/markdown/render-post-markdown';

const BLOCK_BOUNDARY_TAGS = new Set([
  'blockquote',
  'br',
  'caption',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'li',
  'ol',
  'p',
  'pre',
  'summary',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'ul',
]);

const BOUNDARY_SPACE = ' ';
const NO_ATTACHMENT_PRESIGNED_URLS: PostDetailAttachmentPresignedUrlResponse[] = [];

// sanitize-html은 글자의 <, >, &를 HTML로 바꿔 준다. &를 먼저 되돌리면 글에 쓴 "&lt;"까지 "<"가 되므로 마지막에 되돌린다.
const restoreEscapedCharacters = (escapedText: string) => {
  return escapedText.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
};

// 돌려주는 값은 글자다. <와 >가 그대로 있으므로 HTML로 넣지 않는다.
export const extractPostPlainText = (markdownSource: string) => {
  const { html } = renderPostMarkdown(markdownSource, NO_ATTACHMENT_PRESIGNED_URLS);
  let hasPendingBoundary = false;

  const markBlockBoundary = (tagName: string) => {
    if (BLOCK_BOUNDARY_TAGS.has(tagName)) hasPendingBoundary = true;
  };

  const plainText = sanitizeHtml(html, {
    allowedAttributes: {},
    allowedTags: [],
    onCloseTag: markBlockBoundary,
    onOpenTag: markBlockBoundary,
    textFilter: (text) => {
      const boundarySpace = hasPendingBoundary ? BOUNDARY_SPACE : '';
      hasPendingBoundary = false;

      return `${boundarySpace}${text}`;
    },
  });

  return restoreEscapedCharacters(plainText).replace(/\s+/g, ' ').trim();
};
