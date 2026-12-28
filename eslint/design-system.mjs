import { plugin as shadcn } from '@shadcn/lint';

import { pageLayout } from './rules/page-layout.mjs';
import { typeScale } from './rules/type-scale.mjs';

export const designSystemConfigs = [
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    plugins: { shadcn },
    settings: { shadcn: { ui: '@/shared/ui' } },
    rules: {
      'shadcn/no-arbitrary-values': 'error',
      // 호출부는 바깥 배치만 정한다. 안쪽 간격과 표현은 컴포넌트가 소유한다.
      'shadcn/no-restyle': ['error', { allow: ['layout'] }],
    },
  },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    ignores: ['src/shared/ui/**'],
    rules: {
      // 컴포넌트 사이 간격은 부모의 gap·padding·정렬이 정하므로 공용 컴포넌트에 margin을 붙이지 않는다.
      'shadcn/no-restyle': [
        'error',
        {
          allow: ['layout'],
          deny: ['m', 'mx', 'my', 'ms', 'me', 'mbs', 'mbe', 'mt', 'mr', 'mb', 'ml'],
          message: {
            layout:
              '"{{className}}"은 <{{component}}>에 붙일 수 없습니다. 공용 컴포넌트의 바깥 여백은 부모의 gap이나 padding으로 정하세요.',
          },
          contracts: [
            // 가운데 열의 너비와 여백은 페이지 틀 토큰이 정한다. 화면은 남는 높이를 채울지만 고른다.
            {
              pattern: '^PageColumn$',
              allow: ['flex-1'],
              message:
                '"{{className}}"은 <PageColumn>에 붙일 수 없습니다. 너비와 여백은 PageColumn이 정합니다. 남는 높이를 채울 때만 flex-1을 쓰세요.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    plugins: { 'design-system': { rules: { 'type-scale': typeScale, 'page-layout': pageLayout } } },
    rules: { 'design-system/type-scale': 'error' },
  },
  {
    // 페이지 가장자리와 만나는 요소를 그리는 파일이다. 이름이 -view.tsx가 아니면 여기에 직접 더한다.
    files: ['src/views/**/*-view.tsx', 'src/app/**/loading.tsx'],
    rules: { 'design-system/page-layout': 'error' },
  },
];
