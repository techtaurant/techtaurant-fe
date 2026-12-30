import { splitSearchMatches } from '@/views/search/lib/split-search-matches';

describe('splitSearchMatches', () => {
  it('겹치지 않는 일치를 모두 나누고, 맞는 조각은 원문의 대소문자 그대로다', () => {
    expect(splitSearchMatches('MCP와 mcp 서버', 'Mcp')).toEqual([
      { text: 'MCP', isMatch: true },
      { text: '와 ', isMatch: false },
      { text: 'mcp', isMatch: true },
      { text: ' 서버', isMatch: false },
    ]);
  });

  it('같은 글자가 이어져도 한 번 맞은 글자는 다시 쓰지 않는다', () => {
    expect(splitSearchMatches('aaa', 'aa')).toEqual([
      { text: 'aa', isMatch: true },
      { text: 'a', isMatch: false },
    ]);
  });

  it('검색어가 비면 글자 전체가 맞지 않은 조각 하나다', () => {
    expect(splitSearchMatches('<b>글자</b>', '')).toEqual([{ text: '<b>글자</b>', isMatch: false }]);
  });

  it.each(['(', '.*', '\\d+', '[a'])('정규식 기호가 든 검색어 "%s"도 적은 글자 그대로 찾는다', (keyword) => {
    expect(splitSearchMatches(`앞 42${keyword}뒤`, keyword)).toEqual([
      { text: '앞 42', isMatch: false },
      { text: keyword, isMatch: true },
      { text: '뒤', isMatch: false },
    ]);
  });

  it('소문자로 바꾸면 길이가 달라지는 글자나 이모지가 앞에 있어도 맞는 자리가 밀리지 않는다', () => {
    expect(splitSearchMatches('İİ🚀 Kotlin 입문', 'kotlin')).toEqual([
      { text: 'İİ🚀 ', isMatch: false },
      { text: 'Kotlin', isMatch: true },
      { text: ' 입문', isMatch: false },
    ]);
  });
});
