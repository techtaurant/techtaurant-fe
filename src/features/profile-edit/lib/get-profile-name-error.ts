export const PROFILE_NAME_MAX_LENGTH = 30;

// 앞뒤 공백을 뺀 이름을 받는다. 예전에 긴 이름을 만든 사람도 소개를 바꿀 수 있게, 지금 이름 그대로면 길이를 보지 않는다.
export const getProfileNameError = (name: string, savedName: string): string | null => {
  if (name === savedName) return null;
  if (name === '') return '이름을 입력해 주세요.';
  if (name.length > PROFILE_NAME_MAX_LENGTH) return `이름은 ${PROFILE_NAME_MAX_LENGTH}자까지 쓸 수 있어요.`;
  return null;
};
