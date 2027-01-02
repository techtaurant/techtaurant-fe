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
            // 줄의 제목은 길면 줄을 바꾼다. 한 줄로 줄일지는 목록이 놓인 자리에 따라 화면이 고른다.
            { pattern: '^ItemTitle$', allow: ['layout', 'line-clamp-1'] },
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
    files: [
      'src/views/**/*-view.tsx',
      'src/features/organization-edit/ui/organization-form.tsx',
      'src/app/**/loading.tsx',
      'src/views/post-detail/ui/post-detail-cover.tsx',
      'src/views/room-detail/ui/room-header.tsx',
      'src/widgets/room-conversation/ui/room-conversation.tsx',
      'src/entities/message/ui/day-divider.tsx',
    ],
    rules: { 'design-system/page-layout': 'error' },
  },
  {
    files: ['src/entities/message/ui/day-divider.tsx'],
    rules: { 'design-system/page-layout': ['error', { allow: ['pt-4'] }] },
  },
  {
    // 링크 머리의 그라데이션은 본문 패널 끝까지 닿고 위 여백은 다른 화면보다 넓다.
    files: ['src/views/link-detail/ui/link-hero.tsx', 'src/views/link-detail/ui/link-detail-skeleton.tsx'],
    rules: { 'design-system/page-layout': ['error', { allow: ['pt-8', 'md:pt-16'] }] },
  },
  // 아래는 같은 파일 안에서 페이지 틀이 아닌 안쪽 요소가 쓰는 값이다. 적지 않은 값은 그대로 오류다.
  {
    files: [
      'src/widgets/owner-page/ui/owner-header.tsx',
      'src/views/organization-detail/ui/organization-detail-skeleton.tsx',
      'src/views/user-detail/ui/user-profile-header-skeleton.tsx',
    ],
    rules: {
      // 프로필과 조직의 머리는 위 여백이 24px이고, 좌우 여백은 768px부터 24px로 넓어진다.
      'design-system/page-layout': ['error', { allow: ['pt-6', 'md:px-6'] }],
    },
  },
  {
    files: ['src/shared/ui/drawer/drawer.tsx'],
    rules: {
      // Base UI가 제공하는 드래그, 방향, 스냅 지점과 겹친 드로어의 위치를 계산한다.
      // 같은 파일에서도 아래에 없는 새 임의 값은 오류다.
      'shadcn/no-arbitrary-values': [
        'error',
        {
          allow: [
            'opacity-[max(var(--drawer-overlay-min-opacity,0),calc(1-var(--drawer-swipe-progress)))]',
            'ease-[cubic-bezier(0.32,0.72,0,1)]',
            'data-ending-style:duration-[calc(var(--drawer-swipe-strength)*400ms)]',
            'data-snap-points:[--drawer-overlay-min-opacity:0.5]',
            'transform-[translate3d(var(--translate-x,0px),var(--translate-y,0px),0)_scale(var(--stack-scale))]',
            'transition-[transform,height,opacity,filter]',
            'ease-[cubic-bezier(0.22,1,0.36,1)]',
            '[interpolate-size:allow-keywords]',
            '[--drawer-content-height:var(--drawer-height,auto)]',
            'data-[swipe-axis=x]:[--drawer-content-width:75%]',
            'data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-6rem)]',
            'data-[swipe-axis=y]:data-snap-points:[--drawer-content-height:100dvh]',
            'data-[swipe-axis=x]:sm:[--drawer-content-width:24rem]',
            '[--bleed:3rem]',
            '[--peek:1rem]',
            '[--stack-height:var(--drawer-frontmost-height,var(--drawer-height,0px))]',
            '[--stack-peek-offset:max(0px,calc((var(--nested-drawers)-var(--stack-progress))*var(--peek)))]',
            '[--stack-progress:clamp(0,var(--drawer-swipe-progress),1)]',
            '[--stack-scale-base:max(0,calc(1-(var(--nested-drawers)*var(--stack-step))))]',
            '[--stack-scale:clamp(0,calc(var(--stack-scale-base)+(var(--stack-step)*var(--stack-progress))),1)]',
            '[--stack-shrink:calc(1-var(--stack-scale))]',
            '[--stack-step:0.05]',
            'data-ending-style:opacity-[0.9999]',
            'data-ending-style:data-nested-drawer-swiping:duration-[calc(var(--drawer-swipe-strength)*400ms)]',
            'data-ending-style:data-swiping:duration-[calc(var(--drawer-swipe-strength)*400ms)]',
            'data-[swipe-direction=down]:[--closed-transform:translate3d(0,calc(100%+var(--drawer-inset,0px)+2px),0)]',
            'data-[swipe-direction=down]:[--translate-y:calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y)-var(--stack-peek-offset)-(var(--stack-shrink)*var(--stack-height)))]',
            'data-[swipe-direction=up]:[--closed-transform:translate3d(0,calc(-100%-var(--drawer-inset,0px)-2px),0)]',
            'data-[swipe-direction=up]:[--translate-y:calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y)+var(--stack-peek-offset)+(var(--stack-shrink)*var(--stack-height)))]',
            'data-[swipe-direction=left]:[--closed-transform:translate3d(calc(-100%-var(--drawer-inset,0px)-2px),0,0)]',
            'data-[swipe-direction=left]:[--translate-x:calc(var(--drawer-swipe-movement-x)+var(--stack-peek-offset)+(var(--stack-shrink)*100%))]',
            'data-[swipe-direction=right]:[--closed-transform:translate3d(calc(100%+var(--drawer-inset,0px)+2px),0,0)]',
            'data-[swipe-direction=right]:[--translate-x:calc(var(--drawer-swipe-movement-x)-var(--stack-peek-offset)-(var(--stack-shrink)*100%))]',
            'ease-[cubic-bezier(0.45,1.005,0,1.005)]',
          ],
        },
      ],
    },
  },
];
