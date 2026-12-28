import { metadata } from '@/app/layout';

describe('사이트 기본 metadata', () => {
  it('브라우저 탭 제목은 Buzzet으로 시작하고, 화면마다 정한 제목 뒤에는 Buzzet이 붙는다', () => {
    expect(metadata.title).toEqual({
      default: 'Buzzet | 개발 경험과 기술 지식을 나누는 공간',
      template: '%s | Buzzet',
    });
  });

  it('공유 미리보기의 사이트 이름은 Buzzet이다', () => {
    expect(metadata.openGraph?.siteName).toBe('Buzzet');
  });

  it('사이트 설명은 "Buzzet은"으로 시작한다', () => {
    expect(metadata.description).toMatch(/^Buzzet은 /);
  });
});
