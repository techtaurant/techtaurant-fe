import { getOrganizationNameError } from '@/features/organization-edit/lib/get-organization-name-error';

describe('조직 이름 길이', () => {
  it.each(['가', ' 가 ', '가'.repeat(31)])('"%s"는 공백을 빼면 2~30자가 아니어서 이유를 알린다', (name) => {
    expect(getOrganizationNameError(name)).toBe('이름은 2~30자로 써 주세요');
  });

  it.each(['테크', '😀😀', '가'.repeat(30), '😀'.repeat(30)])('"%s"는 한 글자씩 세면 범위 안이다', (name) => {
    expect(getOrganizationNameError(name)).toBeNull();
  });
});
