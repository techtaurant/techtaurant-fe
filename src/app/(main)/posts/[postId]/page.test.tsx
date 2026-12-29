/**
 * @jest-environment node
 */
import type { ResolvingMetadata } from 'next';
import { notFound } from 'next/navigation';

import Page, { generateMetadata } from '@/app/(main)/posts/[postId]/page';

// 실제 notFound처럼 오류를 던져 렌더링을 멈춘다.
jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
jest.mock('next/headers', () => ({ cookies: async () => 'accessToken=expired' }));
jest.mock('@/views/post-detail/ui/post-detail-view', () => ({ PostDetailView: () => null }));

const createProps = (postId: string) => ({ params: Promise.resolve({ postId }) });
const parentMetadata = Promise.resolve({ openGraph: null }) as ResolvingMetadata;

describe('/posts/[postId] 페이지', () => {
  const fetchMock = jest.spyOn(global, 'fetch');
  const props = createProps('11111111-1111-4111-8111-111111111111');

  beforeEach(() => {
    fetchMock.mockReset();
    jest.mocked(notFound).mockClear();
  });

  afterAll(() => {
    fetchMock.mockRestore();
  });

  it('주소의 id가 UUID가 아니면 API를 부르지 않고 없는 화면으로 보낸다', async () => {
    fetchMock.mockImplementation(async () => Response.json({ status: 998 }, { status: 500 }));
    const malformedProps = createProps('missing-post');

    await expect(generateMetadata(malformedProps, parentMetadata)).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(Page(malformedProps)).rejects.toThrow('NEXT_NOT_FOUND');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['지운 글(410)', async () => Response.json({ status: 9999 }, { status: 410 })],
    ['서버 오류(500)', async () => Response.json({ status: 998 }, { status: 500 })],
    ['네트워크 끊김', () => Promise.reject(new TypeError('fetch failed'))],
  ])('%s이면 없는 화면 대신 글 화면을 보내고 검색에서 뺀다', async (_, fail) => {
    fetchMock.mockImplementation(fail);

    await expect(Page(props)).resolves.toBeDefined();
    const metadata = await generateMetadata(props, parentMetadata);

    expect(notFound).not.toHaveBeenCalled();
    expect(metadata).toEqual({ title: '게시물', robots: { index: false, follow: false } });
  });

  it('로그인이 만료된 사람에게도 공개 글의 제목을 보낸다', async () => {
    const publicPost = { status: 'PUBLISHED', title: '공개 글 제목', content: '본문', attachmentPresignedUrls: [] };
    fetchMock.mockImplementation(async (_, init) => {
      if (new Headers(init?.headers).has('Cookie')) return Response.json({ status: 3003 }, { status: 401 });
      return Response.json({ status: 0, data: publicPost, message: '' });
    });

    await expect(Page(props)).resolves.toBeDefined();
    const metadata = await generateMetadata(props, parentMetadata);

    expect(notFound).not.toHaveBeenCalled();
    expect(metadata.title).toBe('공개 글 제목');
    expect(metadata.robots).toBeUndefined();
  });
});
