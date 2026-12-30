const PROFILE_HANDLE_MIN_LENGTH = 3;
const PROFILE_HANDLE_MAX_LENGTH = 30;

// 앞에 붙은 골뱅이표를 뺀 뒤에 길이를 재려고, 입력 칸의 maxLength 대신 여기서 자른다.
export const normalizeProfileHandle = (text: string) => {
  const textWithoutAtSign = text.replace(/^[\s@]+/, '').trimEnd();
  return textWithoutAtSign.toLowerCase().slice(0, PROFILE_HANDLE_MAX_LENGTH);
};

// 서버의 형식 `^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9_-]$`를 이유별로 나눈 것이다.
export const getProfileHandleError = (handle: string): string | null => {
  if (handle.length < PROFILE_HANDLE_MIN_LENGTH) return `아이디는 ${PROFILE_HANDLE_MIN_LENGTH}자부터 쓸 수 있어요.`;
  if (/[^a-z0-9._-]/.test(handle)) return '영문 소문자, 숫자, 점, 밑줄, 붙임표만 쓸 수 있어요.';
  if (/^[._-]|\.$/.test(handle)) return '영문이나 숫자로 시작하고, 점으로 끝나지 않아야 해요.';
  return null;
};
