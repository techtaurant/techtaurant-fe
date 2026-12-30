import { getDraftEditPath, getPostEditPath, getProfileTabPath, getSearchPath } from '@/shared/config/navigation';

describe('글쓰기 화면 주소', () => {
  it('글을 고칠 때는 글 id가 담긴 글쓰기 주소로 간다', () => {
    expect(getPostEditPath('p1')).toBe('/write?postId=p1');
  });

  it('임시 저장한 글을 이어 쓸 때는 임시 저장 id가 담긴 글쓰기 주소로 간다', () => {
    expect(getDraftEditPath('d1')).toBe('/write?draftId=d1');
  });
});

describe('프로필 탭의 주소', () => {
  it('고른 탭만 담아 연다', () => {
    expect(getProfileTabPath('u1', 'messages')).toBe('/users/u1?tab=messages');
  });
});

describe('검색 화면 주소', () => {
  it('검색어는 앞뒤 공백을 떼어 담고, 남는 글자가 없으면 값 없는 주소로 간다', () => {
    expect(getSearchPath({ keyword: ' a&b ' })).toBe('/search?query=a%26b');
    expect(getSearchPath({ keyword: '  ' })).toBe('/search');
  });

  it('고른 탭은 검색어 뒤에 담고, 검색어가 없어도 남는다', () => {
    expect(getSearchPath({ keyword: 'a&b', tab: 'orgs' })).toBe('/search?query=a%26b&tab=orgs');
    expect(getSearchPath({ keyword: '', tab: 'links' })).toBe('/search?tab=links');
  });
});
