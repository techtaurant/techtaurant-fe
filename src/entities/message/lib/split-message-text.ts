export type MessageTextSegment =
  | { type: 'text'; text: string }
  | { type: 'url'; text: string; isLink: boolean }
  | { type: 'mention'; text: string; handle: string };

// BE가 mentions를 고를 때 쓰는 규칙(MentionedHandleParser)과 같아야 한다.
// i와 u를 함께 쓰면 U+212A와 U+017F까지 영문으로 보므로 u를 쓰지 않는다.
const URL_SCHEME_OR_MENTION_PATTERN = /https?:\/\/|@([a-z0-9._-]*[a-z0-9_-])/gi;

const URL_DELIMITER_PATTERN = /[\s<>"]/;
const DOMAIN_DELIMITER_PATTERN = /[\s<>"/?#]/;
const DOMAIN_PATTERN = /^[\p{L}\p{M}\p{N}._~%:[\]-]*/u;
// example.com을에서 을을 빼려고, 마지막 이름의 영문이나 숫자 바로 뒤에 한글이 나오면 그 앞까지만 도메인으로 본다.
const LAST_NAME_BEFORE_HANGUL_PATTERN = /(?:^|[.:])[a-z0-9-]+(?=[^!-~][^.:]*[.:]*$)/i;
const TRAILING_PUNCTUATION = ".,!?:;'";

const OPENING_BRACKETS: Record<string, string> = { ')': '(', ']': '[' };
const CLOSING_QUOTES: Record<string, string> = { '“': '”', '‘': '’' };

export const splitMessageText = (text: string): MessageTextSegment[] => {
  const segments: MessageTextSegment[] = [];
  let plainTextStart = 0;

  for (const match of text.matchAll(URL_SCHEME_OR_MENTION_PATTERN)) {
    const isInsideUrl = match.index < plainTextStart;
    if (isInsideUrl) continue;

    const [matchedText, handle] = match;
    const segment: MessageTextSegment | null = handle
      ? { type: 'mention', text: matchedText, handle: handle.toLowerCase() }
      : readUrl(text, match.index, match.index + matchedText.length);
    if (!segment) continue;

    segments.push({ type: 'text', text: text.slice(plainTextStart, match.index) }, segment);
    plainTextStart = match.index + segment.text.length;
  }

  return [...segments, { type: 'text', text: text.slice(plainTextStart) }];
};

const readUrl = (text: string, urlStart: number, domainStart: number): MessageTextSegment | null => {
  const closingQuote = CLOSING_QUOTES[text.charAt(urlStart - 1)];
  const beforePath = text.slice(domainStart, findDelimiter(text, domainStart, DOMAIN_DELIMITER_PATTERN, closingQuote));
  // 브라우저는 https://example.com@hana를 example.com이 아니라 hana로 연다. 이런 주소는 자르지 않고 통째로 건너뛴다.
  const hasUserInfo = beforePath.includes('@');
  const domain = hasUserInfo ? beforePath : readDomain(beforePath);

  const isCutAtDomain = domain.length < beforePath.length;
  const urlEnd = isCutAtDomain
    ? domainStart + domain.length
    : findDelimiter(text, domainStart, URL_DELIMITER_PATTERN, closingQuote);
  const urlEndBeforePunctuation = skipTrailingPunctuation(text, domainStart, urlEnd);
  if (urlEndBeforePunctuation === domainStart) return null;

  // 브라우저는 남는 빗금을 건너뛰고 https:///example.com@hana도 hana로 연다.
  const isDomainEmpty = text.startsWith('/', domainStart);

  return { type: 'url', text: text.slice(urlStart, urlEndBeforePunctuation), isLink: !hasUserInfo && !isDomainEmpty };
};

const findDelimiter = (text: string, start: number, delimiterPattern: RegExp, closingQuote?: string) => {
  const openCounts: Record<string, number> = { '(': 0, '[': 0 };

  for (let index = start; index < text.length; index++) {
    const character = text[index];
    if (delimiterPattern.test(character) || character === closingQuote) return index;
    if (character in openCounts) openCounts[character]++;

    const openingBracket = OPENING_BRACKETS[character];
    if (!openingBracket) continue;
    if (openCounts[openingBracket] === 0) return index;
    openCounts[openingBracket]--;
  }

  return text.length;
};

const readDomain = (beforePath: string) => {
  const [domain] = beforePath.match(DOMAIN_PATTERN) ?? [''];
  const lastName = domain.match(LAST_NAME_BEFORE_HANGUL_PATTERN);
  if (lastName?.index === undefined) return domain;

  return domain.slice(0, lastName.index + lastName[0].length);
};

const skipTrailingPunctuation = (text: string, start: number, end: number) => {
  let trimmedEnd = end;
  while (trimmedEnd > start && TRAILING_PUNCTUATION.includes(text[trimmedEnd - 1])) trimmedEnd--;

  return trimmedEnd;
};
