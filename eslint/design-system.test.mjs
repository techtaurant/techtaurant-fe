import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ESLint } from 'eslint';

// 글자만 검사하므로 실제 파일은 없다. 경로는 어떤 설정이 걸리는지만 정한다.
const PAGE_FILE_PATH = 'src/views/example/ui/example-view.tsx';
const SCREEN_FILE_PATH = 'src/views/example/ui/example-content.tsx';
const FEATURE_FILE_PATH = 'src/features/example/ui/example-form.tsx';
const SHARED_UI_FILE_PATH = 'src/shared/ui/example/example.tsx';
const DRAWER_FILE_PATH = 'src/shared/ui/drawer/drawer.tsx';

const eslint = new ESLint();

function findDesignErrors(jsx, filePath) {
  return findDesignErrorsInSource(
    `import { Button } from '@/shared/ui/button';
import { ItemDescription, ItemTitle } from '@/shared/ui/item';
import { PageColumn } from '@/shared/ui/page-column';

export function Example() {
  return <>${jsx}</>;
}
`,
    filePath,
  );
}

async function findDesignErrorsInSource(sourceCode, filePath) {
  const [{ messages }] = await eslint.lintText(sourceCode, { filePath });

  return messages
    .filter(({ ruleId, severity }) => severity === 2 && /^(?:shadcn|design-system)\//.test(ruleId))
    .map(({ ruleId, message }) => ({ ruleId, className: message.match(/"([^"]+)"/)?.[1] }));
}

test('토큰이 없는 글자 크기는 막고 토큰에 있는 글자 크기는 허용한다', async () => {
  const errors = await findDesignErrors(
    '<div><h2 className="text-xl">제목</h2><p className="text-meta">보조 글자</p></div>',
    SCREEN_FILE_PATH,
  );

  assert.deepEqual(errors, [{ ruleId: 'design-system/type-scale', className: 'text-xl' }]);
});

test('공용 컴포넌트의 변형도 토큰에 있는 글자 크기만 쓴다', async () => {
  const errors = await findDesignErrorsInSource(
    `import { cva } from 'class-variance-authority';

export const exampleVariants = cva('font-medium', {
  variants: { size: { md: 'text-meta', lg: 'text-xl' } },
});
`,
    SHARED_UI_FILE_PATH,
  );

  assert.deepEqual(errors, [{ ruleId: 'design-system/type-scale', className: 'text-xl' }]);
});

test('화면과 공용 컴포넌트 모두 임의 값을 쓰지 못한다', async () => {
  const jsx = '<div className="p-[13px]" />';

  const screenErrors = await findDesignErrors(jsx, SCREEN_FILE_PATH);
  const sharedUiErrors = await findDesignErrors(jsx, SHARED_UI_FILE_PATH);

  const arbitraryPaddingError = { ruleId: 'shadcn/no-arbitrary-values', className: 'p-[13px]' };
  assert.deepEqual(screenErrors, [arbitraryPaddingError]);
  assert.deepEqual(sharedUiErrors, [arbitraryPaddingError]);
});

test('끌어내리는 시트의 스와이프 수식은 drawer.tsx에서만 쓰고 다른 임의 값은 그 파일에서도 쓰지 못한다', async () => {
  const swipeDurationClassName = 'data-ending-style:duration-[calc(var(--drawer-swipe-strength)*400ms)]';
  const jsx = `<div className="${swipeDurationClassName} p-[13px]" />`;

  const drawerErrors = await findDesignErrors(jsx, DRAWER_FILE_PATH);
  const sharedUiErrors = await findDesignErrors(jsx, SHARED_UI_FILE_PATH);

  const swipeDurationError = { ruleId: 'shadcn/no-arbitrary-values', className: swipeDurationClassName };
  const arbitraryPaddingError = { ruleId: 'shadcn/no-arbitrary-values', className: 'p-[13px]' };
  assert.deepEqual(drawerErrors, [arbitraryPaddingError]);
  assert.deepEqual(sharedUiErrors, [swipeDurationError, arbitraryPaddingError]);
});

test('화면은 공용 버튼의 너비만 정하고 배경색과 바깥 여백은 바꾸지 못한다', async () => {
  const errors = await findDesignErrors('<Button className="bg-muted mt-4 w-full">저장</Button>', SCREEN_FILE_PATH);

  assert.deepEqual(errors, [
    { ruleId: 'shadcn/no-restyle', className: 'bg-muted' },
    { ruleId: 'shadcn/no-restyle', className: 'mt-4' },
  ]);
});

test('화면은 가운데 열이 남는 높이를 채우게만 하고 최대 너비는 바꾸지 못한다', async () => {
  const errors = await findDesignErrors(
    '<PageColumn className="max-w-lg flex-1">가운데 열</PageColumn>',
    SCREEN_FILE_PATH,
  );

  assert.deepEqual(errors, [{ ruleId: 'shadcn/no-restyle', className: 'max-w-lg' }]);
});

test('화면은 목록 줄의 제목을 한 줄로 줄이고 너비를 정할 수 있지만 글자 크기와 바깥 여백은 바꾸지 못한다', async () => {
  const errors = await findDesignErrors(
    '<ItemTitle className="line-clamp-1 w-full text-lg mt-2">제목</ItemTitle>',
    SCREEN_FILE_PATH,
  );

  assert.deepEqual(errors, [
    { ruleId: 'shadcn/no-restyle', className: 'text-lg' },
    { ruleId: 'shadcn/no-restyle', className: 'mt-2' },
  ]);
});

test('한 줄로 줄이는 클래스는 목록 줄의 제목에만 붙일 수 있다', async () => {
  const errors = await findDesignErrors(
    '<ItemDescription className="line-clamp-1">설명</ItemDescription>',
    SCREEN_FILE_PATH,
  );

  assert.deepEqual(errors, [{ ruleId: 'shadcn/no-restyle', className: 'line-clamp-1' }]);
});

test('페이지 가장자리 여백은 페이지 틀 토큰으로만 정한다', async () => {
  const errors = await findDesignErrors(
    '<div><div className="px-6" /><div className="px-page-gutter" /></div>',
    PAGE_FILE_PATH,
  );

  assert.deepEqual(errors, [{ ruleId: 'design-system/page-layout', className: 'px-6' }]);
});

test('페이지 틀이 아닌 파일은 여백을 자유롭게 정하고 글자 크기 규칙은 그대로 지킨다', async () => {
  const errors = await findDesignErrors('<div className="px-6 text-xl" />', FEATURE_FILE_PATH);

  assert.deepEqual(errors, [{ ruleId: 'design-system/type-scale', className: 'text-xl' }]);
});

test('이름과 상관없이 클래스로 쓰는 상수의 값도 디자인 규칙을 지킨다', async () => {
  const errors = await findDesignErrorsInSource(
    `import { cn } from '@/shared/lib/cn';

const headingStyle = 'text-xl';
const spacing = { page: 'px-6' };

export function Example() {
  return <h2 className={cn(spacing.page)}><span className={headingStyle}>제목</span></h2>;
}
`,
    PAGE_FILE_PATH,
  );

  assert.deepEqual(errors, [
    { ruleId: 'design-system/type-scale', className: 'text-xl' },
    { ruleId: 'design-system/page-layout', className: 'px-6' },
  ]);
});

test('클래스로 쓰지 않는 상수의 글자는 검사하지 않는다', async () => {
  const errors = await findDesignErrorsInSource(
    `const classExample = 'text-xl px-6';

export function Example() {
  return <p className="text-meta">{classExample}</p>;
}
`,
    PAGE_FILE_PATH,
  );

  assert.deepEqual(errors, []);
});
