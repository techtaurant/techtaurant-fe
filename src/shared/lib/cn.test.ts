/** @jest-environment node */
import { readFileSync } from 'node:fs';

import { cn } from '@/shared/lib/cn';

const readTextSizeNames = () => {
  const globalsCss = readFileSync('src/app/globals.css', 'utf8');

  // --text-meta--line-height처럼 크기에 딸린 값은 클래스가 되지 않으므로 뺀다.
  return [...globalsCss.matchAll(/^\s*--text-((?:\w+-)*\w+):/gm)].map(([, textSizeName]) => textSizeName);
};

describe('cn', () => {
  it('글자색과 새 글자 크기를 함께 주면 둘 다 남는다', () => {
    expect(cn('text-primary-foreground', 'text-control-sm')).toBe('text-primary-foreground text-control-sm');
  });

  it('기본 글자 크기 뒤에 새 글자 크기를 주면 새 크기만 남는다', () => {
    expect(cn('text-sm', 'text-meta')).toBe('text-meta');
  });

  it('globals.css에 정의한 글자 크기는 모두 앞의 글자 크기를 대신한다', () => {
    const textSizeClasses = readTextSizeNames().map((textSizeName) => `text-${textSizeName}`);

    expect(textSizeClasses).not.toHaveLength(0);
    expect(textSizeClasses.map((textSizeClass) => cn('text-base', textSizeClass))).toEqual(textSizeClasses);
  });
});
