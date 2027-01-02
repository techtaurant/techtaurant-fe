import { getSelectedUserProfileTab } from '@/views/user-detail/model/user-profile-tabs';

describe('주소의 ?tab=으로 고른 프로필 탭', () => {
  it.each([null, 'posts', 'reposts', 'unknown'])('값이 %s이면 블로그 탭이다', (tabValue) => {
    expect(getSelectedUserProfileTab(tabValue)).toEqual({ value: 'posts', label: '블로그' });
  });
});
