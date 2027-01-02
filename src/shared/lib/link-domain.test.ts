import { getLinkDomain } from '@/shared/lib/link-domain';

it('정규 주소에서 포트와 경로를 뺀 도메인을 구한다', () => {
  expect(getLinkDomain('https://example.com:8443/a')).toBe('example.com');
});
