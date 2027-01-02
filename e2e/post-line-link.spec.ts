import { type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';

import { loginAsMember } from './common/member';
import { getPostLines, publishPost } from './common/post';
import { createUniqueName } from './common/unique-name';

async function publishPostWithLines(context: BrowserContext, sourceLines: string[]) {
  await loginAsMember(context, createUniqueName('김디비'));
  const postId = await publishPost(context, {
    title: createUniqueName('줄 링크로 여는 글'),
    content: sourceLines.join('\n'),
    tags: [createUniqueName('e2e')],
  });
  const postLines = await getPostLines(context, postId);
  const getLineId = (sourceLine: string) => {
    const lineNumber = sourceLines.indexOf(sourceLine) + 1;
    return postLines.find((line) => line.lineNumber === lineNumber)!.id;
  };

  return { postId, getLineId };
}

type Rgb = [number, number, number];

const isSameColor = (color: Rgb, expected: Rgb) =>
  color.every((channel, index) => Math.abs(channel - expected[index]) <= 2);

// 상자를 찍은 그림에서, 줄의 세로 가운데를 지나는 픽셀을 왼쪽부터 돌려준다.
async function readPixelRow(page: Page, box: Locator, line: Locator): Promise<Rgb[]> {
  const png = (await box.screenshot()).toString('base64');
  const [boxTop, lineCenter] = await Promise.all([
    box.evaluate((element) => element.getBoundingClientRect().top),
    line.evaluate((element) => {
      const { top, height } = element.getBoundingClientRect();
      return top + height / 2;
    }),
  ]);

  return page.evaluate(
    async ({ png, y }) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      canvas.drawImage(bitmap, 0, 0);
      const { data } = canvas.getImageData(0, y, bitmap.width, 1);

      return Array.from({ length: bitmap.width }, (_, x): [number, number, number] => [
        data[x * 4],
        data[x * 4 + 1],
        data[x * 4 + 2],
      ]);
    },
    { png, y: Math.floor(lineCenter - boxTop) },
  );
}

// 바탕 토큰 위에 다른 토큰을 주어진 진하기로 칠한 색이다.
const readTokenColor = (page: Page, base: string, overlay = base, opacity = 1) =>
  page.evaluate(
    ({ base, overlay, opacity }): [number, number, number] => {
      const tokens = getComputedStyle(document.documentElement);
      const canvas = new OffscreenCanvas(1, 1).getContext('2d')!;
      canvas.fillStyle = tokens.getPropertyValue(base);
      canvas.fillRect(0, 0, 1, 1);
      canvas.globalAlpha = opacity;
      canvas.fillStyle = tokens.getPropertyValue(overlay);
      canvas.fillRect(0, 0, 1, 1);
      const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data;

      return [red, green, blue];
    },
    { base, overlay, opacity },
  );

// 줄에 안쪽 여백이 생겨도 드러나게, 줄의 상자가 아니라 글자가 놓인 자리를 잰다.
const readLineTextPositions = (codeBox: Locator) =>
  codeBox.locator('[data-source-line]').evaluateAll((lines) =>
    lines.map((line) => {
      const text = document.createRange();
      text.selectNodeContents(line);
      const { left, top, width, height } = text.getBoundingClientRect();
      const box = line.closest('pre')!.getBoundingClientRect();
      return { left: left - box.left, top: top - box.top, width, height };
    }),
  );

test.describe('줄 링크로 여는 글', () => {
  test('문단, 목록 항목, 코드의 줄 id가 본문에 있고 그 줄에 원문의 글자가 있다', async ({ context, page }) => {
    const { postId, getLineId } = await publishPostWithLines(context, [
      '비동기 I/O를 켜면 읽기가 빨라져요.',
      '',
      '- 첫째 항목이에요.',
      '- 둘째 항목이에요.',
      '',
      '~~~sql',
      'SHOW io_method;',
      'SELECT pg_reload_conf();',
      '~~~',
    ]);

    for (const { sourceLine, text } of [
      { sourceLine: '비동기 I/O를 켜면 읽기가 빨라져요.', text: '비동기 I/O를 켜면 읽기가 빨라져요.' },
      { sourceLine: '- 둘째 항목이에요.', text: '둘째 항목이에요.' },
      { sourceLine: 'SELECT pg_reload_conf();', text: 'SELECT pg_reload_conf();' },
    ]) {
      const lineId = getLineId(sourceLine);
      await page.goto(`/posts/${postId}?line=${lineId}`);

      await expect(page.locator(`[data-line="${lineId}"]`)).toHaveText(text);
    }
  });

  test('?line= 주소로 바로 열면 그 줄이 화면 안에 있고 주소의 line이 남는다', async ({ context, page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    const paragraphs = Array.from({ length: 60 }, (_, index) => `${index + 1}번째 문단이에요.`);
    const { postId, getLineId } = await publishPostWithLines(
      context,
      paragraphs.flatMap((paragraph) => [paragraph, '']),
    );
    const lineId = getLineId('40번째 문단이에요.');

    await page.goto(`/posts/${postId}?line=${lineId}`);

    await expect(page.locator(`[data-line="${lineId}"]`)).toHaveText('40번째 문단이에요.');
    await expect(page.locator(`[data-line="${lineId}"]`)).toBeInViewport();
    await expect(page).toHaveURL(new RegExp(`\\?line=${lineId}$`));
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`코드 줄은 왼쪽 선과 옅은 초록 띠로, 문단은 회색 띠로 표시한다: ${theme}`, async ({ context, page }) => {
      await page.addInitScript((theme) => localStorage.setItem('theme', theme), theme);
      const { postId, getLineId } = await publishPostWithLines(context, [
        '비동기 I/O를 켜면 읽기가 빨라져요.',
        '',
        '~~~sql',
        'SHOW io_method;',
        'SELECT pg_reload_conf();',
        'SELECT 1;',
        '~~~',
      ]);
      const codeBox = page.locator('[data-post-content] pre');
      const selectedLine = page.locator('[data-selected]');

      await page.goto(`/posts/${postId}`);
      await expect(page.locator('[data-line]')).toHaveCount(4);
      const plainTextPositions = await readLineTextPositions(codeBox);

      await page.goto(`/posts/${postId}?line=${getLineId('SELECT pg_reload_conf();')}`);
      await expect(selectedLine).toHaveText('SELECT pg_reload_conf();');
      const barColor = await readTokenColor(page, '--primary-text');
      const codeBandColor = await readTokenColor(page, '--muted', '--primary-text', 0.12);
      const codeRow = await readPixelRow(page, codeBox, selectedLine);
      const barWidth = codeRow.findIndex((color) => !isSameColor(color, barColor));

      expect(barWidth, '코드 상자의 왼쪽 끝에 붙은 선의 폭').toBe(4);
      expect(isSameColor(codeRow[barWidth], codeBandColor), `선 바로 옆의 색 ${codeRow[barWidth]}`).toBe(true);
      expect(isSameColor(codeRow.at(-1)!, codeBandColor), `코드 상자 오른쪽 끝의 색 ${codeRow.at(-1)}`).toBe(true);
      expect(await readLineTextPositions(codeBox)).toEqual(plainTextPositions);

      const nextRow = await readPixelRow(page, codeBox, codeBox.getByText('SELECT 1;'));
      const codeBoxColor = await readTokenColor(page, '--muted');
      expect(isSameColor(nextRow[0], codeBoxColor), `고르지 않은 줄의 색 ${nextRow[0]}`).toBe(true);

      await page.goto(`/posts/${postId}?line=${getLineId('비동기 I/O를 켜면 읽기가 빨라져요.')}`);
      await expect(selectedLine).toHaveText('비동기 I/O를 켜면 읽기가 빨라져요.');
      // 768px 이상에서는 글이 사이드바 옆의 카드 위에 놓인다.
      const paragraphBandColor = await readTokenColor(page, '--card', '--accent', 0.6);
      const paragraphRow = await readPixelRow(page, selectedLine, selectedLine);
      for (const color of [paragraphRow[0], paragraphRow.at(-1)!]) {
        expect(isSameColor(color, paragraphBandColor), `문단 띠의 색 ${color}`).toBe(true);
      }
    });
  }
});
