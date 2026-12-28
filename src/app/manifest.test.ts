/** @jest-environment node */
import { existsSync } from 'node:fs';

import manifest from '@/app/manifest';

describe('홈 화면에 더할 때 쓰는 앱 정보', () => {
  it('이름은 Buzzet이고, 열면 첫 화면(/)에서 시작한다', () => {
    expect(manifest()).toMatchObject({ name: 'Buzzet', start_url: '/' });
  });

  it.each(['192x192', '512x512'])('%s 아이콘의 파일이 public에 있다', (sizes) => {
    const icon = manifest().icons?.find((candidate) => candidate.sizes === sizes);

    expect(icon).toBeDefined();
    expect(existsSync(`public${icon?.src}`)).toBe(true);
  });
});
