const LENGTH_ERROR = '이름은 2~30자로 써 주세요';

export const getOrganizationNameError = (name: string) => {
  const length = [...name.trim()].length;
  return length < 2 || length > 30 ? LENGTH_ERROR : null;
};
