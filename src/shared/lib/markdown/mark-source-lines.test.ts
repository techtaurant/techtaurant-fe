import type { Options } from 'markdown-it';

import { highlightCode } from '@/shared/lib/markdown/highlight-code';
import { renderPostMarkdownWithSourceLines } from '@/shared/lib/markdown/render-post-markdown';

const renderPost = (sourceLines: string[], highlight?: Options['highlight']) => {
  const container = document.createElement('div');
  container.innerHTML = renderPostMarkdownWithSourceLines(sourceLines.join('\n'), [], highlight).html;

  return container;
};

const readMarkedLines = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-source-line]'), (element) => [
    Number(element.getAttribute('data-source-line')),
    element.textContent,
  ]);

const readMarkedLinesInOneSpace = (container: HTMLElement) =>
  readMarkedLines(container).map(([lineNumber, text]) => [lineNumber, String(text).replace(/\s+/g, ' ')]);

describe('글 본문의 원문 줄 표시', () => {
  describe('문단과 목록', () => {
    it('한 줄 문단은 문단에, 여러 줄 문단은 줄마다 원문의 줄 번호를 붙인다', () => {
      const container = renderPost([
        '한 줄 문단',
        '',
        '첫 줄',
        '**둘째** 줄',
        '',
        '역슬래시로 바꾼 줄\\',
        '역슬래시 다음 줄',
        '',
        '공백 둘로 바꾼 줄  ',
        '공백 둘 다음 줄',
      ]);

      expect(readMarkedLines(container)).toEqual([
        [1, '한 줄 문단'],
        [3, '첫 줄'],
        [4, '둘째 줄'],
        [6, '역슬래시로 바꾼 줄'],
        [7, '역슬래시 다음 줄'],
        [9, '공백 둘로 바꾼 줄'],
        [10, '공백 둘 다음 줄'],
      ]);
      expect(container.querySelector('p[data-source-line="1"]')).not.toBeNull();
      expect(container.querySelectorAll('p > span[data-source-line]')).toHaveLength(6);
      expect(container.querySelectorAll('p > br')).toHaveLength(3);
    });

    it('글쓴이가 쓴 <br>은 줄로 세지 않고, 그 뒤에서 줄이 바뀐 문단은 원문의 두 줄로 나눈다', () => {
      const container = renderPost(['첫 줄<br>첫 줄의 뒷부분', '둘째 줄']);

      expect(readMarkedLines(container)).toEqual([
        [1, '첫 줄첫 줄의 뒷부분'],
        [2, '둘째 줄'],
      ]);
    });

    it('목록과 중첩 목록의 항목, 인용 안의 문단에 자기 줄 번호를 붙인다', () => {
      const container = renderPost([
        '- 바깥 항목',
        '  - 안쪽 항목',
        '- 두 줄 항목',
        '  항목의 둘째 줄',
        '',
        '> 인용 첫 줄',
        '> 인용 둘째 줄',
        '>',
        '> 인용의 다른 문단',
        '',
        '1. 떨어진 항목',
        '',
        '2. 떨어진 다음 항목',
      ]);

      expect(readMarkedLines(container)).toEqual([
        [1, '바깥 항목'],
        [2, '안쪽 항목'],
        [3, '두 줄 항목'],
        [4, '항목의 둘째 줄'],
        [6, '인용 첫 줄'],
        [7, '인용 둘째 줄'],
        [9, '인용의 다른 문단'],
        [11, '떨어진 항목'],
        [13, '떨어진 다음 항목'],
      ]);
      expect(container.querySelectorAll('ul li > span[data-source-line]')).toHaveLength(4);
    });

    it.each([
      ['굵은 글씨', ['**굵은', '글씨** 다음', '셋째 줄'], '굵은 글씨 다음 셋째 줄'],
      ['줄 안 코드', ['`줄 안', '코드` 다음', '셋째 줄'], '줄 안 코드 다음 셋째 줄'],
      ['글쓴이가 쓴 HTML 태그', ['<b>직접 쓴', '태그</b> 다음', '셋째 줄'], '직접 쓴 태그 다음 셋째 줄'],
      ['링크', ['[링크 안', '글자](https://techtaurant.com/ko) 다음', '셋째 줄'], '링크 안 글자 다음 셋째 줄'],
      ['문장 안 수식', ['$x +', 'y$ 다음', '셋째 줄'], 'x + y 다음 셋째 줄'],
    ])('줄바꿈이 %s 안에 있으면 문단 전체를 첫 줄로 본다', (_, paragraphLines, paragraphText) => {
      const container = renderPost(['앞 문단', '', ...paragraphLines, '', '뒤 문단']);

      expect(readMarkedLinesInOneSpace(container)).toEqual([
        [1, '앞 문단'],
        [3, paragraphText],
        [7, '뒤 문단'],
      ]);
    });
  });

  describe('코드', () => {
    it('울타리 코드와 들여쓴 코드의 줄마다 번호를 붙이고 울타리 줄은 세지 않는다', () => {
      const container = renderPost([
        '```text',
        '울타리 첫 줄',
        '',
        '울타리 셋째 줄',
        '```',
        '',
        '    들여쓴 첫 줄',
        '    들여쓴 둘째 줄',
      ]);

      expect(readMarkedLines(container)).toEqual([
        [2, '울타리 첫 줄\n'],
        [3, '\n'],
        [4, '울타리 셋째 줄\n'],
        [7, '들여쓴 첫 줄\n'],
        [8, '들여쓴 둘째 줄\n'],
      ]);
      expect(container.querySelectorAll('pre > code > span[data-source-line]')).toHaveLength(5);
    });

    it('여러 줄 주석의 색을 줄마다 유지하고 코드의 글자를 바꾸지 않는다', () => {
      const codeLines = ['/**', ' * a < b && c', ' * @returns 결과', ' */', 'const done = "<b>";'];
      const container = renderPost(['```js', ...codeLines, '```'], highlightCode);
      const markedLines = Array.from(container.querySelectorAll('pre code > [data-source-line]'));

      expect(markedLines.map((line) => line.querySelector('.hljs-comment')?.textContent?.trimEnd())).toEqual([
        '/**',
        ' * a < b && c',
        ' * @returns 결과',
        ' */',
        undefined,
      ]);
      expect(markedLines[2].querySelector('.hljs-comment .hljs-doctag')).toHaveTextContent('@returns');
      expect(markedLines[4].querySelector('.hljs-keyword')).toHaveTextContent('const');
      expect(readMarkedLines(container)).toEqual(codeLines.map((line, index) => [index + 2, `${line}\n`]));
      expect(container.querySelector('pre code')?.textContent).toBe(`${codeLines.join('\n')}\n`);
    });
  });

  it('표, 제목, 블록 수식, 다이어그램, 원문 HTML, 이미지만 있는 문단에는 표시하지 않는다', () => {
    const container = renderPost(
      [
        '## 제목',
        '',
        '| 지표 | 값 |',
        '| --- | --- |',
        '| p99 | 3.2 s |',
        '',
        '$$',
        'x^2',
        '$$',
        '',
        '```mermaid',
        'flowchart TD',
        '```',
        '',
        '<div>원문 HTML</div>',
        '',
        '![구조도](/images/node-event-loop.png)',
        '',
        '[![링크로 감싼 구조도](/images/node-event-loop.png)](https://techtaurant.com/ko)',
        '',
        '표시할 문단',
      ],
      highlightCode,
    );

    expect(container.querySelectorAll('h2, table, .math-block, code.language-mermaid, div, img')).toHaveLength(7);
    expect(readMarkedLines(container)).toEqual([[21, '표시할 문단']]);
  });

  it('글쓴이가 본문 HTML에 직접 쓴 data-source-line은 버리고 원문의 줄 번호만 남긴다', () => {
    const container = renderPost([
      '<div data-source-line="99">원문 HTML</div>',
      '',
      '앞 <span data-source-line="98">글자</span> 뒤',
    ]);

    expect(container.querySelector('div')).toHaveTextContent('원문 HTML');
    expect(readMarkedLines(container)).toEqual([[3, '앞 글자 뒤']]);
  });

  it('줄바꿈이 CRLF인 본문도 LF인 본문과 같은 번호와 HTML이 된다', () => {
    const sourceLines = [
      '## 설정',
      '',
      '비동기 I/O를 켜면 읽기가 빨라진다.',
      '',
      '- worker 수를 늘린다',
      '- 측정한다',
      '',
      '~~~sql',
      "ALTER SYSTEM SET io_method = 'worker';",
      'SELECT pg_reload_conf();',
      '~~~',
    ];
    const lfPost = renderPost(sourceLines, highlightCode);
    const crlfPost = renderPost([sourceLines.join('\r\n')], highlightCode);

    expect(readMarkedLines(crlfPost).map(([lineNumber]) => lineNumber)).toEqual([3, 5, 6, 9, 10]);
    expect(crlfPost.innerHTML).toBe(lfPost.innerHTML);
  });
});
