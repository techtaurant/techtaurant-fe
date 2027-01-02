import { tex } from '@mdit/plugin-tex';
import type { Options } from 'markdown-it';
import MarkdownIt from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';
import sanitizeHtml from 'sanitize-html';

import type { PostDetailAttachmentPresignedUrlResponse } from '@/shared/api/generated';
import { isUuid } from '@/shared/lib/is-uuid';
import { markSourceLines } from '@/shared/lib/markdown/mark-source-lines';

export type PostHeading = {
  id: string;
  text: string;
  level: number;
};

const markdown = new MarkdownIt({
  breaks: true,
  html: true,
  langPrefix: 'language-',
  linkify: true,
});

const renderTex = (content: string, displayMode: boolean) => {
  const tag = displayMode ? 'div' : 'span';
  const className = displayMode ? 'math-block' : 'math-inline';

  return `<${tag} class="${className}">${markdown.utils.escapeHtml(content)}</${tag}>`;
};

markdown.use(tex, { delimiters: 'all', render: renderTex });

// 댓글은 원문 HTML을 허용하지 않는다. `<string>` 같은 표기가 태그로 사라지지 않고,
// 작성자가 `class`를 직접 넣을 수 없다.
const commentMarkdown = new MarkdownIt({
  breaks: true,
  html: false,
  langPrefix: 'language-',
  linkify: true,
});

commentMarkdown.use(tex, { delimiters: 'all', render: renderTex });

const ALLOWED_TAGS = [
  'a',
  'abbr',
  'b',
  'bdi',
  'bdo',
  'blockquote',
  'br',
  'caption',
  'code',
  'col',
  'colgroup',
  'dd',
  'del',
  'details',
  'dfn',
  'div',
  'dl',
  'dt',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'kbd',
  'li',
  'mark',
  'ol',
  'p',
  'picture',
  'pre',
  'q',
  'rp',
  'rt',
  'ruby',
  's',
  'samp',
  'small',
  'source',
  'span',
  'strong',
  'sub',
  'summary',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'time',
  'tr',
  'u',
  'ul',
  'var',
  'wbr',
];

const ALLOWED_ATTRIBUTES = [
  'abbr',
  'align',
  'alt',
  'cite',
  'class',
  'colspan',
  'datetime',
  'dir',
  'headers',
  'height',
  'href',
  'loading',
  'media',
  'open',
  'rel',
  'reversed',
  'rowspan',
  'sizes',
  'span',
  'src',
  'srcset',
  'start',
  'target',
  'title',
  'type',
];

// 렌더러가 코드 강조와 수식에 붙이는 값만 둔다. 렌더러가 새 class를 붙이면 여기에도 더해야 화면에 남는다.
const ALLOWED_CLASSES = ['language-*', 'hljs', 'hljs-*', 'math-inline', 'math-block'];

const SOURCE_LINE_ATTRIBUTE = 'data-source-line';
const IMAGE_TOKEN_TYPE = 'image';
const HEADING_TAGS = ['h1', 'h2', 'h3'];

const slugifyHeadingText = (text: string) => {
  return (
    text
      .toLowerCase()
      .replace(/[_\s]+/g, '-')
      .replace(/[^\p{L}\p{N}-]/gu, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'heading'
  );
};

const readHeadingTexts = (html: string) => {
  const texts: string[] = [];

  sanitizeHtml(html, {
    allowedTags: HEADING_TAGS,
    exclusiveFilter: ({ tag, text }) => {
      if (HEADING_TAGS.includes(tag)) texts.push(text.replace(/\s+/g, ' ').trim());

      return false;
    },
  });

  return texts;
};

const sanitizePostHtml = (renderedHtml: string, headingPrefix = '', lineAttribute?: string) => {
  const headingTexts = readHeadingTexts(renderedHtml);
  const headings: PostHeading[] = [];
  const usedIds = new Set<string>();
  let headingIndex = 0;

  const addHeadingId = (tagName: string, attribs: sanitizeHtml.Attributes) => {
    const text = headingTexts[headingIndex++];
    const attributes = { ...attribs };
    delete attributes.id;

    if (!text) return { tagName, attribs: attributes };

    const slug = headingPrefix + slugifyHeadingText(text);
    let id = slug;
    let suffix = 2;
    while (usedIds.has(id)) id = `${slug}-${suffix++}`;
    usedIds.add(id);
    headings.push({ id, text, level: Number(tagName.slice(1)) });

    return { tagName, attribs: { ...attributes, id } };
  };

  const keepRenderedSourceLine = (tagName: string, attribs: sanitizeHtml.Attributes) => {
    const attributes = { ...attribs };
    delete attributes[SOURCE_LINE_ATTRIBUTE];

    if (lineAttribute && attribs[lineAttribute]) attributes[SOURCE_LINE_ATTRIBUTE] = attribs[lineAttribute];

    return { tagName, attribs: attributes };
  };

  const html = sanitizeHtml(renderedHtml, {
    allowedAttributes: { '*': [...ALLOWED_ATTRIBUTES, SOURCE_LINE_ATTRIBUTE], h1: ['id'], h2: ['id'], h3: ['id'] },
    allowedClasses: { '*': ALLOWED_CLASSES },
    transformTags: { h1: addHeadingId, h2: addHeadingId, h3: addHeadingId, '*': keepRenderedSourceLine },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedTags: ALLOWED_TAGS,
    allowProtocolRelative: false,
  });

  return { html, headings };
};

/**
 * 신뢰할 수 없는 게시물 마크다운을 안전하게 렌더링할 수 있는 HTML과 목차 데이터로 변환합니다.
 * 댓글은 원문 HTML을 이스케이프하고 제목 ID 앞에 댓글 ID를 붙입니다.
 */
export function renderPostMarkdown(
  markdownSource: string,
  attachmentPresignedUrls: PostDetailAttachmentPresignedUrlResponse[],
  highlight?: Options['highlight'],
  commentId?: string,
) {
  const markdownRenderer = commentId ? commentMarkdown : markdown;
  const { tokens, env } = parsePostMarkdown(markdownRenderer, markdownSource, attachmentPresignedUrls);
  const renderedHtml = markdownRenderer.renderer.render(tokens, { ...markdownRenderer.options, highlight }, env);
  const headingPrefix = commentId ? `${commentId}-` : '';

  return sanitizePostHtml(renderedHtml, headingPrefix);
}

/**
 * 게시물 마크다운을 `renderPostMarkdown`처럼 변환하고, 줄마다 원문의 줄 번호를 `data-source-line`으로 남깁니다.
 */
export function renderPostMarkdownWithSourceLines(
  markdownSource: string,
  attachmentPresignedUrls: PostDetailAttachmentPresignedUrlResponse[],
  highlight?: Options['highlight'],
): { html: string; headings: PostHeading[] } {
  const { tokens, env } = parsePostMarkdown(markdown, markdownSource, attachmentPresignedUrls);
  const options = { ...markdown.options, highlight };
  const lineAttribute = markSourceLines(markdown, tokens, options, env);

  return sanitizePostHtml(markdown.renderer.render(tokens, options, env), '', lineAttribute);
}

const parsePostMarkdown = (
  markdownRenderer: MarkdownIt,
  markdownSource: string,
  attachmentPresignedUrls: PostDetailAttachmentPresignedUrlResponse[],
) => {
  const presignedUrlByAttachmentId = new Map(
    attachmentPresignedUrls.map(({ attachmentId, presignedUrl }) => [attachmentId, presignedUrl]),
  );

  // parse와 render는 같은 env를 공유해야 참조 링크 정의가 유지된다.
  const env = {};
  const tokens = markdownRenderer.parse(markdownSource, env);

  replaceAttachmentImageSources(tokens, presignedUrlByAttachmentId);

  return { tokens, env };
};

// 본문은 이미지를 `![alt](attachmentId)`로 참조한다. attachmentId는 URI 형태가 아니라
// ALLOWED_URI를 통과하지 못해 sanitize 단계에서 지워지므로, 그 전에 토큰의 src를 바꾼다.
const replaceAttachmentImageSources = (tokens: Token[], presignedUrlByAttachmentId: Map<string, string>) => {
  for (const token of getImageTokens(tokens)) {
    const attachmentId = token.attrGet('src');
    const presignedUrl = attachmentId && presignedUrlByAttachmentId.get(attachmentId);

    if (presignedUrl) {
      token.attrSet('src', presignedUrl);
    } else if (attachmentId && isUuid(attachmentId)) {
      token.attrSet('src', '');
    }
  }
};

// 이미지의 설명 안에 적은 이미지는 글자로만 남으므로 찾지 않는다.
const getImageTokens = (tokens: Token[]): Token[] => {
  return tokens.flatMap((token) => (token.type === IMAGE_TOKEN_TYPE ? [token] : getImageTokens(token.children ?? [])));
};

/**
 * 게시물 마크다운에서 이미지로 그려지는 첨부의 ID를 나온 순서대로 돌려줍니다.
 */
export const getPostImageAttachmentIds = (markdownSource: string) => {
  const imageSources = getImageTokens(markdown.parse(markdownSource, {})).map((token) => token.attrGet('src') ?? '');

  return [...new Set(imageSources.filter(isUuid))];
};
