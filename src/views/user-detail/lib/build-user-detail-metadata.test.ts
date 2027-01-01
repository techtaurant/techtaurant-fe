import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { buildUserDetailMetadata } from '@/views/user-detail/lib/build-user-detail-metadata';

const PROFILE = createUserProfile({ id: 'abc', name: '홍길동' });

describe('buildUserDetailMetadata', () => {
  it('프로필이 없으면 일반 제목과 noindex, nofollow만 낸다', () => {
    expect(buildUserDetailMetadata(undefined, {})).toEqual({
      title: '사용자',
      robots: { index: false, follow: false },
    });
  });

  it.each([{ tab: 'messages' }, { category: 'java' }])(
    '전체 글을 보이는 블로그 탭이 아닌 URL이면 작성자 제목을 유지하고 noindex, follow를 내며 canonical은 두지 않는다 (%j)',
    (searchParams) => {
      expect(buildUserDetailMetadata(PROFILE, searchParams)).toEqual({
        title: '홍길동의 글',
        robots: { index: false, follow: true },
      });
    },
  );

  it.each([{}, { tab: 'posts' }, { sort: 'VIEW' }])(
    '블로그 탭의 전체 글을 보이는 URL이면 작성자 제목과 canonical을 내고 robots는 루트를 상속한다 (%j)',
    (searchParams) => {
      expect(buildUserDetailMetadata(PROFILE, searchParams)).toEqual({
        title: '홍길동의 글',
        alternates: { canonical: '/users/abc' },
      });
    },
  );

  it('소개가 있으면 줄바꿈을 공백으로 바꿔 설명으로 낸다', () => {
    const profile = createUserProfile({ name: '홍길동', bio: 'DB와 로그를 봅니다\n\n커피도 봅니다' });

    expect(buildUserDetailMetadata(profile, {})).toMatchObject({
      title: '홍길동의 글',
      description: 'DB와 로그를 봅니다 커피도 봅니다',
    });
  });
});
