import { expect, test } from '@playwright/test';

import { createShotPlan, createShotPlanFromEnvironment, toShotPathName } from './shots/shot-plan';

test.describe('캡처 파일 이름', { tag: '@no-api' }, () => {
  for (const [routePath, expectedPathName] of [
    ['/', 'home'],
    ['/rooms', 'rooms'],
    ['/rooms/react', 'rooms-react'],
    ['/rooms/react/', 'rooms-react'],
    ['/search?query=next', 'search-query-next'],
    ['/rooms/리액트', 'rooms-리액트'],
  ]) {
    test(`${routePath} 경로는 ${expectedPathName}로 이름 짓는다`, () => {
      expect(toShotPathName(routePath)).toBe(expectedPathName);
    });
  }
});

test.describe('찍을 목록', { tag: '@no-api' }, () => {
  const originalRoutePaths = process.env.SHOTS_ROUTE_PATHS;

  test.afterEach(() => {
    if (originalRoutePaths === undefined) {
      delete process.env.SHOTS_ROUTE_PATHS;
    } else {
      process.env.SHOTS_ROUTE_PATHS = originalRoutePaths;
    }
  });

  test('경로 하나를 1440px, 390px과 다크, 라이트로 4장 찍는다', () => {
    const shots = createShotPlan(['/']);

    const desktop = { width: 1440, height: 900 };
    const mobile = { width: 390, height: 844 };
    expect(shots).toEqual([
      { routePath: '/', viewport: desktop, theme: 'dark', fileName: 'home-1440-dark.png' },
      { routePath: '/', viewport: desktop, theme: 'light', fileName: 'home-1440-light.png' },
      { routePath: '/', viewport: mobile, theme: 'dark', fileName: 'home-390-dark.png' },
      { routePath: '/', viewport: mobile, theme: 'light', fileName: 'home-390-light.png' },
    ]);
  });

  test('경로마다 4장씩 찍고, 같은 경로를 두 번 줘도 한 번만 찍는다', () => {
    const shots = createShotPlan(['/', '/rooms', '/']);

    expect(shots.map((shot) => shot.fileName)).toEqual([
      'home-1440-dark.png',
      'home-1440-light.png',
      'home-390-dark.png',
      'home-390-light.png',
      'rooms-1440-dark.png',
      'rooms-1440-light.png',
      'rooms-390-dark.png',
      'rooms-390-light.png',
    ]);
  });

  test('경로가 없으면 사용법을 알려 준다', () => {
    expect(() => createShotPlan([])).toThrow('찍을 경로를 하나 이상 주세요. 예: pnpm shots / /rooms');
  });

  test('"/"로 시작하지 않는 경로는 받지 않는다', () => {
    expect(() => createShotPlan(['/', 'rooms'])).toThrow('경로는 "/"로 시작해야 합니다: rooms');
  });

  test('SHOTS_ROUTE_PATHS의 JSON 배열 경로로 찍을 목록을 만든다', () => {
    process.env.SHOTS_ROUTE_PATHS = JSON.stringify(['/rooms']);

    const shots = createShotPlanFromEnvironment();

    expect(shots.map((shot) => shot.fileName)).toEqual([
      'rooms-1440-dark.png',
      'rooms-1440-light.png',
      'rooms-390-dark.png',
      'rooms-390-light.png',
    ]);
  });
});
