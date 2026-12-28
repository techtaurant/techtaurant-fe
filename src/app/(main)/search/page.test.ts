import { metadata } from '@/app/(main)/search/page';

describe('검색 페이지', () => {
  it('검색 엔진에는 등록하지 않고 화면의 링크는 따라가게 한다', () => {
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});
