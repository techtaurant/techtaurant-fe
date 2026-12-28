import { isNavPathActive } from '@/widgets/app-shell/lib/is-nav-path-active';

describe('isNavPathActive', () => {
  it('메뉴의 아래 주소에서는 현재 메뉴이고, 앞 글자만 같은 주소에서는 아니다', () => {
    expect(isNavPathActive('/write', '/write/drafts')).toBe(true);
    expect(isNavPathActive('/write', '/writers')).toBe(false);
  });

  it('홈은 홈 화면이 열리는 두 주소에서만 현재 메뉴이고, 글 화면에서는 아니다', () => {
    expect(isNavPathActive('/', '/')).toBe(true);
    expect(isNavPathActive('/', '/posts')).toBe(true);
    expect(isNavPathActive('/', '/posts/1')).toBe(false);
  });
});
