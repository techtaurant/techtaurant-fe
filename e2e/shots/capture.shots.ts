import path from 'node:path';

import { test } from '@playwright/test';

import { captureShot } from './capture-shot';
import { createShotPlanFromEnvironment, SHOTS_DIRECTORY } from './shot-plan';

for (const shot of createShotPlanFromEnvironment()) {
  test(`${shot.routePath} ${shot.viewport.width}px ${shot.theme}`, async ({ page }) => {
    await captureShot(page, shot, path.resolve(SHOTS_DIRECTORY, shot.fileName));
  });
}
