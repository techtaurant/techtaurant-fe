import { createLinkDetail } from '@/entities/link/testing/create-link-detail';
import { buildLinkDetailMetadata } from '@/views/link-detail/lib/build-link-detail-metadata';

it('링크가 있으면 정규 경로와 원문의 제목과 요약을 쓰고 그 안의 링크만 따라간다', () => {
  const link = createLinkDetail();

  expect(buildLinkDetailMetadata(link)).toMatchObject({
    title: link.title,
    description: link.summary,
    alternates: { canonical: `/links/${link.id}` },
    robots: { index: false, follow: true },
  });
});

it('링크를 읽지 못하면 제목을 링크로 두고 검색 로봇이 따라가지 않게 한다', () => {
  expect(buildLinkDetailMetadata(undefined)).toEqual({ title: '링크', robots: { index: false, follow: false } });
});
