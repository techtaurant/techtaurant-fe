type SearchTextPart = { text: string; isMatch: boolean };

// 소문자로 바꾸면 길이가 달라지는 글자는 그대로 두어, 찾은 자리로 원문을 그대로 자를 수 있게 한다.
const lowerCaseKeepingLength = (text: string) =>
  Array.from(text, (character) => {
    const lowerCased = character.toLowerCase();
    return lowerCased.length === character.length ? lowerCased : character;
  }).join('');

// 겹치지 않는 일치를 모두 나눈다. 맞는 조각도 대소문자는 원문 그대로다.
export const splitSearchMatches = (text: string, keyword: string): SearchTextPart[] => {
  const searchedText = lowerCaseKeepingLength(text);
  const searchedKeyword = lowerCaseKeepingLength(keyword);
  const textParts: SearchTextPart[] = [];
  let partStart = 0;

  while (searchedKeyword) {
    const matchStart = searchedText.indexOf(searchedKeyword, partStart);
    if (matchStart === -1) break;

    const matchEnd = matchStart + searchedKeyword.length;
    if (matchStart > partStart) textParts.push({ text: text.slice(partStart, matchStart), isMatch: false });
    textParts.push({ text: text.slice(matchStart, matchEnd), isMatch: true });
    partStart = matchEnd;
  }

  if (partStart < text.length) textParts.push({ text: text.slice(partStart), isMatch: false });

  return textParts;
};
