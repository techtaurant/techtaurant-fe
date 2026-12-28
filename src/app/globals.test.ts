/** @jest-environment node */
import { readFileSync } from 'node:fs';

const MINIMUM_TEXT_CONTRAST = 4.5;

const globalsCss = readFileSync('src/app/globals.css', 'utf8');
const legacyTokensCss = readFileSync('src/app/legacy-tokens.css', 'utf8');

const THEMES = [
  { name: '라이트', blockPattern: /^\s*:root \{([^}]*)\}/gm },
  { name: '다크', blockPattern: /^\s*\.dark \{([^}]*)\}/gm },
];
const [, DARK_THEME] = THEMES;

const HUE_TOKENS = ['hue-1', 'hue-2', 'hue-3', 'hue-4', 'hue-5', 'hue-6', 'hue-7', 'hue-8'];

// [글자 토큰, 배경 토큰]
const TEXT_PAIRS = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['accent-foreground', 'accent'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'card'],
  ['muted-foreground', 'muted'],
  ['muted-foreground', 'accent'],
  ['primary-text', 'background'],
  ['primary-text', 'card'],
  ['reading-foreground', 'background'],
  ['reading-foreground', 'card'],
  ['destructive', 'background'],
  ['destructive', 'card'],
  ['sidebar-foreground', 'sidebar'],
  ['sidebar-accent-foreground', 'sidebar-accent'],
  ['foreground', 'muted'],
  ['code-keyword', 'muted'],
  ['code-string', 'muted'],
  ...HUE_TOKENS.map((hueToken) => ['foreground', hueToken]),
];

// 같은 선택자의 블록이 여러 개여도 모두 읽는다. 헤더 높이처럼 색이 아닌 변수만 담은 :root가 앞에 있을 수 있다.
const readHexTokens = (blockPattern: RegExp): Record<string, string> => {
  const declarations = [...globalsCss.matchAll(blockPattern)].map(([, block]) => block).join('\n');
  const hexTokens = [...declarations.matchAll(/^\s*--([\w-]+):\s*(#[0-9a-f]{6});/gim)];

  return Object.fromEntries(hexTokens.map(([, tokenName, hex]) => [tokenName, hex]));
};

const readTokenNames = (css: string) => {
  return [...css.matchAll(/^\s*--([\w-]+):/gm)].map(([, tokenName]) => tokenName);
};

const getRelativeLuminance = (hex: string) => {
  const [red, green, blue] = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const getContrastRatio = (textHex: string, backgroundHex: string) => {
  const textLuminance = getRelativeLuminance(textHex);
  const backgroundLuminance = getRelativeLuminance(backgroundHex);
  const lighter = Math.max(textLuminance, backgroundLuminance);
  const darker = Math.min(textLuminance, backgroundLuminance);

  return (lighter + 0.05) / (darker + 0.05);
};

describe('globals.css 색 토큰', () => {
  it.each(THEMES)('$name: 글자색과 배경색 29쌍의 대비가 모두 4.5:1 이상이다', ({ blockPattern }) => {
    const hexTokens = readHexTokens(blockPattern);

    expect(TEXT_PAIRS).toHaveLength(29);
    expect(Object.keys(hexTokens)).toEqual(expect.arrayContaining(TEXT_PAIRS.flat()));

    const lowContrastPairs = TEXT_PAIRS.filter(([textToken, backgroundToken]) => {
      return getContrastRatio(hexTokens[textToken], hexTokens[backgroundToken]) < MINIMUM_TEXT_CONTRAST;
    });

    expect(lowContrastPairs).toEqual([]);
  });

  it.each(THEMES)('$name: 앱 바탕, 사이드바, 카드 순으로 밝아진다', ({ blockPattern }) => {
    const hexTokens = readHexTokens(blockPattern);

    expect(Object.keys(hexTokens)).toEqual(expect.arrayContaining(['canvas', 'sidebar', 'card']));

    const sidebarLuminance = getRelativeLuminance(hexTokens.sidebar);

    expect(getRelativeLuminance(hexTokens.canvas)).toBeLessThan(sidebarLuminance);
    expect(getRelativeLuminance(hexTokens.card)).toBeGreaterThan(sidebarLuminance);
  });

  it('다크의 바탕, 카드, 팝업, 강조색, 본문 글자색은 시안의 값이다', () => {
    expect(readHexTokens(DARK_THEME.blockPattern)).toMatchObject({
      background: '#121212',
      card: '#181818',
      popover: '#282828',
      primary: '#1ed760',
      'primary-foreground': '#000000',
      'reading-foreground': '#e6e6e6',
    });
  });

  it('새 토큰과 지금 화면만 쓰는 토큰은 같은 이름을 함께 정의하지 않는다', () => {
    const tokenNames = readTokenNames(globalsCss);
    const legacyTokenNames = readTokenNames(legacyTokensCss);

    expect(legacyTokenNames).not.toHaveLength(0);
    expect(legacyTokenNames.filter((legacyTokenName) => tokenNames.includes(legacyTokenName))).toEqual([]);
  });
});
