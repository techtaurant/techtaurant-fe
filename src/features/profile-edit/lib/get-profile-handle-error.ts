const PROFILE_HANDLE_MIN_LENGTH = 3;
const PROFILE_HANDLE_MAX_LENGTH = 30;

const lowercaseWithoutAtSign = (text: string) => text.replace(/^[\s@]+/, '').toLowerCase();

// 앞에 붙은 골뱅이표를 뺀 뒤에 길이를 재야 해서, 입력 칸의 maxLength 대신 커서 앞의 방금 넣은 글자를 여기서 자른다.
export const normalizeProfileHandle = (text: string, caretPosition: number) => {
  const fullHandle = lowercaseWithoutAtSign(text).trimEnd();
  const lengthBeforeCaret = Math.min(lowercaseWithoutAtSign(text.slice(0, caretPosition)).length, fullHandle.length);
  const overflowLength = Math.max(0, fullHandle.length - PROFILE_HANDLE_MAX_LENGTH);
  const keptLengthBeforeCaret = Math.max(0, lengthBeforeCaret - overflowLength);
  const handle = fullHandle.slice(0, keptLengthBeforeCaret) + fullHandle.slice(lengthBeforeCaret);

  return { handle: handle.slice(0, PROFILE_HANDLE_MAX_LENGTH), caretPosition: keptLengthBeforeCaret };
};

// 서버의 형식 `^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9_-]$`를 이유별로 나눈 것이다.
export const getProfileHandleError = (handle: string): string | null => {
  if (handle.length < PROFILE_HANDLE_MIN_LENGTH) return `아이디는 ${PROFILE_HANDLE_MIN_LENGTH}자부터 쓸 수 있어요.`;
  if (/[^a-z0-9._-]/.test(handle)) return '영문 소문자, 숫자, 점, 밑줄, 붙임표만 쓸 수 있어요.';
  if (/^[._-]|\.$/.test(handle)) return '영문이나 숫자로 시작하고, 점으로 끝나지 않아야 해요.';
  return null;
};
