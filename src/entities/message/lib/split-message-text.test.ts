/** @jest-environment node */
import { domainToUnicode } from 'node:url';

import { splitMessageText } from '@/entities/message/lib/split-message-text';

// urls는 주소로 알아보고 건너뛰는 범위, links는 그 가운데 화면이 여는 것이다. 둘이 같으면 links를 적지 않는다.
type Example = { id: string; rule: string; text: string; urls: string[]; links?: string[]; handles: string[] };

// BE의 MentionedHandleParser 테스트와 같은 표다. 한쪽만 바꾸면 저장된 멘션과 화면의 링크가 어긋난다.
const SHARED_EXAMPLES: Example[] = [
  {
    id: 'josa-after-domain',
    rule: '도메인 바로 뒤의 한글은 주소가 아니다',
    text: 'https://example.com을 읽었어요 @min',
    urls: ['https://example.com'],
    handles: ['min'],
  },
  {
    id: 'josa-sentence',
    rule: '도메인 뒤에 붙은 말과 마침표는 주소가 아니다',
    text: 'https://example.com입니다.',
    urls: ['https://example.com'],
    handles: [],
  },
  {
    id: 'josa-space-mention',
    rule: '도메인 뒤의 조사 다음에 띄어 쓴 @는 멘션이다',
    text: 'https://example.com을 @hana님',
    urls: ['https://example.com'],
    handles: ['hana'],
  },
  {
    id: 'josa-joined-mention',
    rule: '도메인 자리에 @가 있으면 조사 앞부분도 링크로 만들지 않는다',
    text: 'https://example.com을@hana님',
    urls: ['https://example.com을@hana님'],
    links: [],
    handles: [],
  },
  {
    id: 'port-josa',
    rule: '포트 뒤의 한글은 주소가 아니다',
    text: 'http://localhost:3000에서 봐요',
    urls: ['http://localhost:3000'],
    handles: [],
  },
  {
    id: 'paren-balanced',
    rule: '짝이 맞는 닫는 괄호는 주소다',
    text: 'https://example.com/Foo_(bar)',
    urls: ['https://example.com/Foo_(bar)'],
    handles: [],
  },
  {
    id: 'paren-nested',
    rule: '겹친 괄호도 짝이 맞으면 주소다',
    text: 'https://example.com/경로_(a(b)) @Soo',
    urls: ['https://example.com/경로_(a(b))'],
    handles: ['soo'],
  },
  {
    id: 'paren-outer',
    rule: '바깥 괄호와 마침표는 뺀다',
    text: '(https://example.com/Foo_(bar)).',
    urls: ['https://example.com/Foo_(bar)'],
    handles: [],
  },
  {
    id: 'paren-outer-domain',
    rule: '도메인 뒤의 바깥 괄호와 조사는 주소가 아니다',
    text: '문서(https://example.com)를 보세요',
    urls: ['https://example.com'],
    handles: [],
  },
  {
    id: 'paren-outer-path-josa',
    rule: '경로 뒤의 바깥 괄호와 조사는 주소가 아니다',
    text: '문서(https://example.com/a)를 보세요',
    urls: ['https://example.com/a'],
    handles: [],
  },
  {
    id: 'paren-outer-mention',
    rule: '바깥 괄호 뒤의 @는 멘션이다',
    text: '(https://example.com/a)@hana',
    urls: ['https://example.com/a'],
    handles: ['hana'],
  },
  {
    id: 'bracket-outer',
    rule: '대괄호도 짝으로 가린다',
    text: '[https://example.com/a[0]]',
    urls: ['https://example.com/a[0]'],
    handles: [],
  },
  {
    id: 'punctuation',
    rule: '끝의 문장부호는 주소가 아니다',
    text: 'https://example.com/a?b=1&c=2, http://example.org/d. https://example.net/e!?',
    urls: ['https://example.com/a?b=1&c=2', 'http://example.org/d', 'https://example.net/e'],
    handles: [],
  },
  {
    id: 'at-in-path',
    rule: '주소 안의 @는 멘션이 아니다',
    text: 'https://example.com/@hana',
    urls: ['https://example.com/@hana'],
    handles: [],
  },
  {
    id: 'at-in-query',
    rule: '쿼리의 @는 멘션이 아니고, 대문자로 쓴 주소도 찾는다',
    text: 'HTTP://example.com/@hana?to=@jay @min',
    urls: ['HTTP://example.com/@hana?to=@jay'],
    handles: ['min'],
  },
  {
    id: 'at-in-fragment',
    rule: '프래그먼트의 @는 멘션이 아니다',
    text: 'https://example.com/#@hana @jay',
    urls: ['https://example.com/#@hana'],
    handles: ['jay'],
  },
  {
    id: 'hangul-domain',
    rule: '한글 도메인, 경로, 쿼리, 프래그먼트를 자르지 않는다',
    text: 'https://예시.한국/메모?검색=가나#요약',
    urls: ['https://예시.한국/메모?검색=가나#요약'],
    handles: [],
  },
  {
    id: 'hangul-label',
    rule: '영문과 한글을 섞은 도메인 이름은 자르지 않는다',
    text: 'https://abc한글.com/a 와 https://www.한글abc.kr',
    urls: ['https://abc한글.com/a', 'https://www.한글abc.kr'],
    handles: [],
  },
  {
    id: 'hangul-path',
    rule: '괄호 뒤에 이어지는 한글 경로를 자르지 않는다',
    text: 'https://example.com/서울_(도시)의_역사',
    urls: ['https://example.com/서울_(도시)의_역사'],
    handles: [],
  },
  {
    id: 'multiple-urls',
    rule: '여러 주소를 줄바꿈에서도 나눈다',
    text: 'https://a.com/1 https://b.com/2\nhttps://c.com/3',
    urls: ['https://a.com/1', 'https://b.com/2', 'https://c.com/3'],
    handles: [],
  },
  {
    id: 'newline-mention',
    rule: '줄바꿈 뒤의 @는 멘션이다',
    text: 'https://example.com/@hana\n@jay',
    urls: ['https://example.com/@hana'],
    handles: ['jay'],
  },
  {
    id: 'comma-joined-domains',
    rule: '도메인 뒤의 쉼표에서 주소가 나뉜다',
    text: 'https://a.com,https://b.com',
    urls: ['https://a.com', 'https://b.com'],
    handles: [],
  },
  {
    id: 'space-feff',
    rule: 'U+FEFF도 공백이다',
    text: 'https://example.com\ufeff@hana',
    urls: ['https://example.com'],
    handles: ['hana'],
  },
  {
    id: 'space-ideographic',
    rule: '전각 공백에서 끝난다',
    text: 'https://example.com\u3000@hana',
    urls: ['https://example.com'],
    handles: ['hana'],
  },
  {
    id: 'space-nbsp',
    rule: '줄바꿈 없는 공백에서 끝난다',
    text: 'https://example.com/a\u00a0@hana',
    urls: ['https://example.com/a'],
    handles: ['hana'],
  },
  {
    id: 'space-2028',
    rule: '줄 구분 문자에서 끝난다',
    text: 'https://example.com/a\u2028@hana',
    urls: ['https://example.com/a'],
    handles: ['hana'],
  },
  {
    id: 'percent-encoded',
    rule: '인코딩한 글자를 자르지 않는다',
    text: 'https://example.com/a%28b%29?ref=a+b#c',
    urls: ['https://example.com/a%28b%29?ref=a+b#c'],
    handles: [],
  },
  {
    id: 'query-paren',
    rule: '쿼리의 짝이 맞는 괄호는 주소다',
    text: 'https://example.com?q=(a) 입니다.',
    urls: ['https://example.com?q=(a)'],
    handles: [],
  },
  {
    id: 'mention-rules',
    rule: '멘션만 있는 글은 앞뒤 글자와 대소문자에 상관없이 찾는다',
    text: '고마워요@Hana님, (@min.jun.) @HANA @하나 @',
    urls: [],
    handles: ['hana', 'min.jun'],
  },
  { id: 'scheme-only', rule: '주소가 없으면 링크가 아니다', text: 'https:// @hana', urls: [], handles: ['hana'] },
  {
    id: 'path-josa',
    rule: '경로 뒤의 조사는 글자와 구분할 수 없어 주소에 둔다',
    text: 'https://example.com/docs를 @min',
    urls: ['https://example.com/docs를'],
    handles: ['min'],
  },
  {
    id: 'hangul-tld-josa',
    rule: '한글 도메인 뒤의 조사도 구분할 수 없어 주소에 둔다',
    text: 'https://예시.한국을 보세요',
    urls: ['https://예시.한국을'],
    handles: [],
  },
  {
    id: 'domain-paren-text',
    rule: '도메인 뒤의 괄호는 주소가 아니다',
    text: 'https://example.com(공식)',
    urls: ['https://example.com'],
    handles: [],
  },
  {
    id: 'path-paren-text',
    rule: '경로 뒤의 짝이 맞는 괄호는 주소다',
    text: 'https://example.com/a(공식)',
    urls: ['https://example.com/a(공식)'],
    handles: [],
  },
  {
    id: 'quotes',
    rule: '곧은 따옴표와 꺾쇠에서 끝난다',
    text: '"https://example.com/a"라고 <https://example.com/b>',
    urls: ['https://example.com/a', 'https://example.com/b'],
    handles: [],
  },
  {
    id: 'colon-semicolon-quote',
    rule: '끝의 쌍점, 쌍반점, 작은따옴표를 뺀다',
    text: "https://example.com/a: 'https://example.com/b'; https://example.com/c;",
    urls: ['https://example.com/a', 'https://example.com/b', 'https://example.com/c'],
    handles: [],
  },
  {
    id: 'userinfo',
    rule: '도메인 자리에 @가 있으면 링크도 멘션도 아니다',
    text: 'https://example.com@hana @min',
    urls: ['https://example.com@hana'],
    links: [],
    handles: ['min'],
  },
  {
    id: 'userinfo-password',
    rule: '비밀번호가 든 주소는 뒤의 조사까지 한 덩어리로 건너뛴다',
    text: 'https://user:pass@example.com을 @min',
    urls: ['https://user:pass@example.com을'],
    links: [],
    handles: ['min'],
  },
  {
    id: 'userinfo-hangul',
    rule: '@ 앞에 한글이 있어도 그 앞을 링크로 만들지 않는다',
    text: 'https://abc한글@example.com @min',
    urls: ['https://abc한글@example.com'],
    links: [],
    handles: ['min'],
  },
  {
    id: 'userinfo-password-hangul',
    rule: '비밀번호에 한글이 있어도 그 앞을 링크로 만들지 않는다',
    text: 'https://user:abc한글@example.com @min',
    urls: ['https://user:abc한글@example.com'],
    links: [],
    handles: ['min'],
  },
  {
    id: 'userinfo-comma',
    rule: '쉼표로 붙여 쓴 @도 도메인 자리에 있다',
    text: 'https://example.com,@hana',
    urls: ['https://example.com,@hana'],
    links: [],
    handles: [],
  },
  {
    id: 'at-after-query',
    rule: '/, ?, # 뒤의 @는 주소의 일부다',
    text: 'https://example.com/a?to=x@hana',
    urls: ['https://example.com/a?to=x@hana'],
    handles: [],
  },
  {
    id: 'userinfo-with-path',
    rule: '링크로 만들지 않는 주소 안의 @도 멘션이 아니다',
    text: 'https://user@example.com/@hana?to=@jay',
    urls: ['https://user@example.com/@hana?to=@jay'],
    links: [],
    handles: [],
  },
  {
    id: 'userinfo-empty',
    rule: '@ 앞이 비어도 링크가 아니다',
    text: 'https://@hana',
    urls: ['https://@hana'],
    links: [],
    handles: [],
  },
  {
    id: 'path-comma-url',
    rule: '경로 안의 다른 주소는 나누지 않는다',
    text: 'https://a.com/1,https://b.com/2',
    urls: ['https://a.com/1,https://b.com/2'],
    handles: [],
  },
  {
    id: 'mention-ascii-only',
    rule: 'U+212A와 U+017F는 영문이 아니다',
    text: '@\u212aim @\u017foon @MIN',
    urls: [],
    handles: ['min'],
  },
  {
    id: 'scheme-ascii-only',
    rule: '주소의 시작도 ASCII 영문만 본다',
    text: 'http\u017f://example.com/@hana',
    urls: [],
    handles: ['hana'],
  },
  {
    id: 'curly-quotes',
    rule: '주소를 바로 감싼 둥근 따옴표에서 끝난다',
    text: '“https://example.com/a”라고, ‘https://example.com/b’',
    urls: ['https://example.com/a', 'https://example.com/b'],
    handles: [],
  },
  {
    id: 'curly-apostrophe-in-path',
    rule: '감싸지 않은 둥근 따옴표는 자르지 않는다',
    text: 'https://example.com/It’s_me',
    urls: ['https://example.com/It’s_me'],
    handles: [],
  },
  {
    id: 'domain-underscore',
    rule: '도메인 이름의 밑줄에서는 끝나지 않는다',
    text: 'https://example.com_a/@hana',
    urls: ['https://example.com_a/@hana'],
    handles: [],
  },
  {
    id: 'domain-underscore-hangul',
    rule: '밑줄이 든 이름 뒤의 한글은 자르지 않는다',
    text: 'https://example.com_a을 @min',
    urls: ['https://example.com_a을'],
    handles: ['min'],
  },
  {
    id: 'ipv6-host',
    rule: '대괄호로 감싼 IPv6 주소도 찾는다',
    text: 'http://[::1]/a @min',
    urls: ['http://[::1]/a'],
    handles: ['min'],
  },
  {
    id: 'curly-quote-sentence',
    rule: '둥근 따옴표가 문장을 감싸면 주소에 남는다',
    text: '“문서는 https://example.com/a”',
    urls: ['https://example.com/a”'],
    handles: [],
  },
];

// 브라우저가 여는 곳이 적힌 도메인과 다르면 링크로 만들지 않는다. 화면의 링크에만 적용하는 규칙이라 BE의 표에는 없다.
const LINK_ONLY_EXAMPLES: Example[] = [
  {
    id: 'empty-domain',
    rule: '도메인이 비면 링크가 아니다',
    text: 'https:///example.com@hana',
    urls: ['https:///example.com@hana'],
    links: [],
    handles: [],
  },
  {
    id: 'empty-domain-slashes',
    rule: '빗금이 더 많아도 링크가 아니다',
    text: 'https:////example.com@hana',
    urls: ['https:////example.com@hana'],
    links: [],
    handles: [],
  },
  {
    id: 'empty-domain-mention',
    rule: '도메인이 빈 주소 안의 @도 멘션이 아니다',
    text: 'https:///@hana',
    urls: ['https:///@hana'],
    links: [],
    handles: [],
  },
  {
    id: 'encoded-dot',
    rule: '도메인의 %2e는 점으로 풀려 다른 곳이 열리므로 링크가 아니다',
    text: 'https://example.com%2eevil.com',
    urls: ['https://example.com%2eevil.com'],
    links: [],
    handles: [],
  },
  {
    id: 'encoded-in-hangul-domain',
    rule: '한글 도메인에 든 %도 링크가 아니다',
    text: 'https://예시%2e한국.com',
    urls: ['https://예시%2e한국.com'],
    links: [],
    handles: [],
  },
  {
    id: 'fullwidth-domain',
    rule: '전각 영문은 보통 영문으로 바뀌므로 링크가 아니다',
    text: 'https://ex\uff41mple.com',
    urls: ['https://ex\uff41mple.com'],
    links: [],
    handles: [],
  },
  {
    id: 'invisible-domain',
    rule: '보이지 않는 글자는 사라지므로 링크가 아니다',
    text: 'https://exam\ufe0fple.com',
    urls: ['https://exam\ufe0fple.com'],
    links: [],
    handles: [],
  },
  {
    id: 'kelvin-domain',
    rule: 'U+212A는 U+006B로 바뀌므로 링크가 아니다',
    text: 'https://\u212aim.com',
    urls: ['https://\u212aim.com'],
    links: [],
    handles: [],
  },
  {
    id: 'short-ip',
    rule: '줄여 쓴 IP 주소는 링크가 아니다',
    text: 'https://127.1/a',
    urls: ['https://127.1/a'],
    links: [],
    handles: [],
  },
  {
    id: 'hex-ip',
    rule: '16진수로 쓴 IP 주소는 링크가 아니다',
    text: 'https://0x7f.0.0.1',
    urls: ['https://0x7f.0.0.1'],
    links: [],
    handles: [],
  },
  {
    id: 'uppercase-port',
    rule: '대문자 도메인과 기본 포트는 그대로 링크다',
    text: 'https://EXAMPLE.com:443/a',
    urls: ['https://EXAMPLE.com:443/a'],
    handles: [],
  },
  {
    id: 'hangul-domain-link',
    rule: '한글 도메인은 punycode로 열려도 그대로 링크다',
    text: 'https://예시.한국/메모',
    urls: ['https://예시.한국/메모'],
    handles: [],
  },
  {
    id: 'decomposed-hangul-domain',
    rule: '자모로 풀어 쓴 한글 도메인도 그대로 링크다',
    text: 'https://\u1112\u1161\u11ab\u1100\u1173\u11af.kr',
    urls: ['https://\u1112\u1161\u11ab\u1100\u1173\u11af.kr'],
    handles: [],
  },
  {
    id: 'ipv6-link',
    rule: '대괄호로 감싼 IPv6 주소는 그대로 링크다',
    text: 'http://[::1]:3000/a',
    urls: ['http://[::1]:3000/a'],
    handles: [],
  },
  {
    id: 'encoded-path',
    rule: '경로에만 있는 %는 그대로 링크다',
    text: 'https://example.com/a%2eb%2Fc?d=%40e',
    urls: ['https://example.com/a%2eb%2Fc?d=%40e'],
    handles: [],
  },
  {
    id: 'at-path-start',
    rule: '도메인이 있으면 경로의 @는 링크에 든다',
    text: 'https://example.com/@hana',
    urls: ['https://example.com/@hana'],
    handles: [],
  },
  {
    id: 'at-query-value',
    rule: '도메인이 있으면 쿼리의 @는 링크에 든다',
    text: 'https://example.com/?to=@hana',
    urls: ['https://example.com/?to=@hana'],
    handles: [],
  },
];

const EXAMPLES = [...SHARED_EXAMPLES, ...LINK_ONLY_EXAMPLES];

const findLinks = (text: string) =>
  splitMessageText(text)
    .filter((segment) => segment.type === 'url')
    .filter(({ isLink }) => isLink)
    .map((segment) => segment.text);

// 브라우저가 영문 대문자를 소문자로, 풀어 쓴 한글을 모아 쓴 글자로 바꾸는 것은 같은 도메인이다.
const getWrittenDomain = (url: string) => {
  const [domainWithPort] = url.replace(/^https?:\/\//i, '').split(/[/?#]/);
  const domain = domainWithPort.replace(/:\d+$/, '');

  return domain.replace(/[A-Z]/g, (letter) => letter.toLowerCase()).normalize();
};

const getOpenedPlace = (link: string) => {
  if (!URL.canParse(link)) return { link, domain: '열리지 않음' };
  const { username, password, hostname } = new URL(link);

  // 브라우저는 한글 도메인을 punycode로 바꾸므로 되돌려서 견준다.
  return { link, username, password, domain: domainToUnicode(hostname) };
};

const LAST_CODE_POINT = 0x10ffff;

const getDomainCharacters = () =>
  Array.from({ length: LAST_CODE_POINT + 1 }, (_, codePoint) => String.fromCodePoint(codePoint)).filter((character) =>
    /[\p{L}\p{M}\p{N}._~%:[\]-]/u.test(character),
  );

describe('splitMessageText', () => {
  it.each(EXAMPLES)('$rule ($id)', ({ text, urls, links = urls, handles }) => {
    const segments = splitMessageText(text);

    const foundUrls = segments.filter(({ type }) => type === 'url').map((segment) => segment.text);
    const foundHandles = segments.filter((segment) => segment.type === 'mention').map(({ handle }) => handle);
    expect({ urls: foundUrls, links: findLinks(text), handles: [...new Set(foundHandles)] }).toEqual({
      urls,
      links,
      handles,
    });
    expect(segments.map((segment) => segment.text).join('')).toBe(text);
  });

  it('링크를 누르면 언제나 주소에 적힌 도메인이 열린다', () => {
    const links = EXAMPLES.flatMap(({ text }) => findLinks(text));

    expect(links.map(getOpenedPlace)).toEqual(
      links.map((link) => ({ link, username: '', password: '', domain: getWrittenDomain(link) })),
    );
    expect(links.map(getWrittenDomain)).not.toContain('');
  });

  it('도메인에 어떤 글자가 들어도, 링크가 되면 적힌 도메인이 열린다', () => {
    const urls = getDomainCharacters().map((character) => `https://a${character}b.com`);

    const links = urls.flatMap(findLinks);
    const linksToOtherPlaces = links.filter((link) => getOpenedPlace(link).domain !== getWrittenDomain(link));

    expect(linksToOtherPlaces).toEqual([]);
    expect(links).toEqual(expect.arrayContaining(['https://a가b.com', 'https://a힣b.com', 'https://aZb.com']));
  });
});
