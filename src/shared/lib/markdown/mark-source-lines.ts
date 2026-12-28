import type MarkdownIt from 'markdown-it';
import type { Options } from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';

const VOID_TAGS = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'source', 'track', 'wbr']);

// 줄마다 다시 여는 강조 태그의 상한이다. 없으면 깊게 겹친 짧은 코드가 거대한 HTML이 된다. 실제 코드는 5겹 안쪽이다.
const MAX_REOPENED_TAGS = 8;

type CodeBlock = { token: Token; firstLineNumber: number };

/**
 * 문단, 목록 항목, 코드의 각 줄에 원문의 줄 번호(1부터)를 속성으로 붙이고, 그 속성의 임시 이름을 돌려줍니다.
 * 표, 제목, 블록 수식, 다이어그램, 원문 HTML, 이미지만 있는 문단에는 붙이지 않습니다.
 */
export function markSourceLines(markdown: MarkdownIt, tokens: Token[], options: Options, env: object) {
  const codeBlocks = renderCodeBlocks(markdown, tokens, options, env);
  const lineAttribute = createLineAttribute(markdown.renderer.render(tokens, options, env));

  tokens.forEach((token, index) => {
    if (token.type === 'paragraph_open') markParagraphLines(markdown, token, tokens[index + 1], lineAttribute);
  });
  codeBlocks.forEach((codeBlock) => markCodeLines(codeBlock, lineAttribute));

  return lineAttribute;
}

// 글쓴이가 줄 표시를 흉내 낼 수 없도록 결과에 없는 이름을 고른다. 엔티티나 서식으로 쪼갠 이름은 그린 뒤에야
// 드러나므로 원문이 아니라 HTML을 본다. 닫지 않은 태그 때문에 이 이름이 결과에 남을 수 있어, 무작위로
// 만들면 서버와 브라우저의 HTML이 달라진다.
const createLineAttribute = (unmarkedHtml: string) => {
  const usedNumbers = new Set(Array.from(unmarkedHtml.matchAll(/data-rendered-line-(\d+)/gi), ([, number]) => number));
  let unusedNumber = 0;
  while (usedNumbers.has(String(unusedNumber))) unusedNumber++;

  return `data-rendered-line-${unusedNumber}`;
};

const markParagraphLines = (markdown: MarkdownIt, paragraph: Token, inline: Token, lineAttribute: string) => {
  if (!paragraph.map || !inline.children || !hasReadableText(inline.children)) return;

  const [startLine, endLine] = paragraph.map;
  const lines = splitParagraphLines(inline.children, endLine - startLine) ?? [inline.children];

  // 빽빽한 목록의 문단은 <p> 없이 그려져 문단에 붙인 속성이 사라진다.
  if (lines.length === 1 && !paragraph.hidden) {
    paragraph.attrSet(lineAttribute, String(startLine + 1));
    return;
  }

  const { Token } = markdown.core.State.prototype;
  inline.children = lines.flatMap((line, lineIndex) => {
    const lineOpen = new Token('source_line_open', 'span', 1);
    lineOpen.attrSet(lineAttribute, String(startLine + lineIndex + 1));
    const lineClose = new Token('source_line_close', 'span', -1);
    const lineBreak = line.at(-1);

    return lineBreak && isLineBreak(lineBreak)
      ? [lineOpen, ...line.slice(0, -1), lineClose, lineBreak]
      : [lineOpen, ...line, lineClose];
  });
};

const hasReadableText = (children: Token[]) =>
  children.some(({ type, content }) => type !== 'image' && type !== 'html_inline' && content.trim() !== '');

const isLineBreak = ({ type, level }: Token) => level === 0 && (type === 'softbreak' || type === 'hardbreak');

// 줄마다 끝의 줄바꿈 토큰까지 담아 돌려준다. 줄바꿈이 다른 서식이나 태그 안에 있으면 나눌 수 없어 null이다.
const splitParagraphLines = (children: Token[], sourceLineCount: number) => {
  const lines: Token[][] = [[]];
  const openTagNames: string[] = [];

  for (const child of children) {
    lines[lines.length - 1].push(child);

    if (child.type === 'html_inline') {
      const [, slash, tagName] = /^<(\/?)([a-z][^\s/>]*)/i.exec(child.content.toLowerCase()) ?? [];
      if (!tagName || VOID_TAGS.has(tagName)) continue;
      if (!slash) openTagNames.push(tagName);
      else if (openTagNames.pop() !== tagName) return null;
    }

    if (!isLineBreak(child)) continue;
    if (openTagNames.length > 0) return null;
    lines.push([]);
  }

  return lines.length === sourceLineCount ? lines : null;
};

const renderCodeBlocks = (markdown: MarkdownIt, tokens: Token[], options: Options, env: object) => {
  const codeBlocks: CodeBlock[] = [];

  for (const token of tokens) {
    if ((token.type !== 'fence' && token.type !== 'code_block') || !token.map) continue;
    if (isDiagram(markdown, token)) continue;

    const firstLineNumber = token.map[0] + (token.type === 'fence' ? 2 : 1);
    const highlightedHtml = markdown.renderer.render([token], options, env);
    token.content = canReopenTags(highlightedHtml)
      ? highlightedHtml
      : markdown.renderer.render([token], { ...options, highlight: null }, env);
    token.type = 'html_block';
    codeBlocks.push({ token, firstLineNumber });
  }

  return codeBlocks;
};

// markdown-it이 울타리의 언어 이름을 만드는 방법과 같아야 `merm&#97;id`도 다이어그램으로 본다.
const isDiagram = (markdown: MarkdownIt, { info }: Token) =>
  markdown.utils.unescapeAll(info).trim().split(/\s+/)[0] === 'mermaid';

const canReopenTags = (codeHtml: string) => {
  let openTagCount = 0;

  for (const [part] of codeHtml.matchAll(/<[^>]+>|\n/g)) {
    if (part.startsWith('</')) openTagCount--;
    else if (part !== '\n') openTagCount++;
    else if (openTagCount > MAX_REOPENED_TAGS) return false;
  }

  return true;
};

const markCodeLines = ({ token, firstLineNumber }: CodeBlock, lineAttribute: string) => {
  token.content = token.content.replace(
    /^(<pre><code[^>]*>)([^]*)(<\/code><\/pre>\n)$/,
    (_, codeOpen: string, code: string, codeClose: string) =>
      codeOpen + wrapCodeLines(code, lineAttribute, firstLineNumber) + codeClose,
  );
};

// 여러 줄에 걸친 강조 태그는 줄 끝에서 닫고 다음 줄에서 다시 연다.
const wrapCodeLines = (codeHtml: string, lineAttribute: string, firstLineNumber: number) => {
  const openTags: string[] = [];
  const codeLines = codeHtml.match(/[^\n]*\n|[^\n]+/g) ?? [];

  return codeLines
    .map((codeLine, lineIndex) => {
      const reopenedTags = openTags.join('');
      const tags = codeLine.match(/<[^>]+>/g) ?? [];

      for (const tag of tags) {
        if (tag.startsWith('</')) openTags.pop();
        else openTags.push(tag);
      }

      // 마지막 줄바꿈 뒤에 닫는 태그만 남으면 원문의 줄이 아니다.
      if (tags.join('') === codeLine) return '';

      const closedTags = '</span>'.repeat(openTags.length);

      return `<span ${lineAttribute}="${firstLineNumber + lineIndex}">${reopenedTags}${codeLine}${closedTags}</span>`;
    })
    .join('');
};
