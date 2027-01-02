import { getScreenTitle } from '@/widgets/app-shell/lib/get-screen-title';

describe('getScreenTitle', () => {
  it.each([
    ['/posts', '홈'],
    ['/activity', '활동'],
    ['/users/my-id', '프로필'],
  ])('%s의 제목은 하단 탭의 이름인 "%s"이다', (pathname, title) => {
    expect(getScreenTitle(pathname, 'my-id')).toBe(title);
  });

  it('하단 탭에 없는 /agents의 앱바 제목은 "에이전트와 토큰"이다', () => {
    expect(getScreenTitle('/agents')).toBe('에이전트와 토큰');
  });

  it.each(['/posts/1', '/users/other-id', '/nope'])('메뉴에 없는 화면(%s)은 제목이 없다', (pathname) => {
    expect(getScreenTitle(pathname, 'my-id')).toBeUndefined();
  });

  it('로그인하지 않은 사람에게는 모든 프로필에 제목이 없다', () => {
    expect(getScreenTitle('/users/my-id')).toBeUndefined();
  });
});
