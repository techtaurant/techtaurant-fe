import { createOrganization } from '@/entities/organization/testing/create-organization';
import { buildOrganizationDetailMetadata } from '@/views/organization-detail/lib/build-organization-detail-metadata';

const ORGANIZATION = createOrganization({
  id: 'organization-id',
  name: '운영 DB 길드',
  description: '운영 DB를 다루는 사람들이 모입니다',
});

describe('buildOrganizationDetailMetadata', () => {
  it('값 없는 주소면 조직 이름과 소개, 자기 주소를 대표 주소로 내고 robots는 루트를 상속한다', () => {
    expect(buildOrganizationDetailMetadata(ORGANIZATION, {})).toEqual({
      title: '운영 DB 길드',
      description: '운영 DB를 다루는 사람들이 모입니다',
      alternates: { canonical: '/orgs/organization-id' },
    });
  });

  it.each([{ tab: 'series' }, { category: 'database/mysql' }])(
    '글 탭이 아니거나 카테고리를 고른 주소면 검색에서 빼고 대표 주소는 값 없는 주소로 둔다 (%j)',
    (searchParams) => {
      expect(buildOrganizationDetailMetadata(ORGANIZATION, searchParams)).toMatchObject({
        robots: { index: false, follow: true },
        alternates: { canonical: '/orgs/organization-id' },
      });
    },
  );

  it('조직이 없으면 종류 이름만 제목으로 쓰고 검색에서 뺀다', () => {
    expect(buildOrganizationDetailMetadata(undefined, {})).toEqual({
      title: '조직',
      robots: { index: false, follow: false },
    });
  });
});
