// PR 스크린샷의 기본 조합이다. 데스크톱 1440px과 모바일 390px을 다크, 라이트로 각각 찍는다.
export const SHOT_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const;

export const SHOT_THEMES = ['dark', 'light'] as const;

// 앱의 ThemeProvider가 화면 모드를 읽는 localStorage 키다.
export const THEME_STORAGE_KEY = 'theme';

export const SHOTS_DIRECTORY = 'screenshots';

// 루트 경로는 글자와 숫자가 없어 이름이 비므로 따로 정한다.
const ROOT_PATH_NAME = 'home';

export type ShotTheme = (typeof SHOT_THEMES)[number];

export type Shot = {
  routePath: string;
  viewport: (typeof SHOT_VIEWPORTS)[number];
  theme: ShotTheme;
  fileName: string;
};

// 경로의 글자와 숫자만 남기고 나머지는 "-"로 잇는다. 예: "/rooms/react" → "rooms-react"
export function toShotPathName(routePath: string): string {
  const pathName = routePath.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return pathName === '' ? ROOT_PATH_NAME : pathName;
}

export function createShotPlan(routePaths: string[]): Shot[] {
  if (routePaths.length === 0) {
    throw new Error('찍을 경로를 하나 이상 주세요. 예: pnpm shots / /rooms');
  }
  const invalidRoutePath = routePaths.find((routePath) => !routePath.startsWith('/'));
  if (invalidRoutePath !== undefined) {
    throw new Error(`경로는 "/"로 시작해야 합니다: ${invalidRoutePath}`);
  }

  const uniqueRoutePaths = [...new Set(routePaths)];
  return uniqueRoutePaths.flatMap((routePath) =>
    SHOT_VIEWPORTS.flatMap((viewport) =>
      SHOT_THEMES.map((theme) => ({
        routePath,
        viewport,
        theme,
        fileName: `${toShotPathName(routePath)}-${viewport.width}-${theme}.png`,
      })),
    ),
  );
}

// run-shots.mjs가 명령줄 경로를 SHOTS_ROUTE_PATHS 환경 변수에 JSON 배열로 넘긴다.
export function createShotPlanFromEnvironment(): Shot[] {
  return createShotPlan(JSON.parse(process.env.SHOTS_ROUTE_PATHS ?? '[]'));
}
