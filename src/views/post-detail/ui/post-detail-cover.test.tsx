import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';

import { useGetPostDetail } from '@/entities/post-detail';
import type { PostDetailResponse } from '@/shared/api/generated';
import { PostDetailView } from '@/views/post-detail/ui/post-detail-view';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/entities/post-detail', () => ({ useGetPostDetail: jest.fn(), useGetPostLines: () => ({}) }));
jest.mock('@/features/post-comments', () => ({ PostDetailCommentsSection: () => null }));
jest.mock('@/features/post-detail-interactions', () => ({ PostDetailActionBar: () => null }));
jest.mock('@/views/post-detail/model/use-record-post-view-once', () => ({ useRecordPostViewOnce: jest.fn() }));
jest.mock('@/views/post-detail/ui/post-detail-article-header', () => ({ PostDetailArticleHeader: () => null }));
jest.mock('@/views/post-detail/ui/post-detail-toc', () => ({ PostDetailToc: () => null }));

// id의 색 번호는 작성자가 3, 조직이 8이다.
const author = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c70', name: '하나', profileImageUrl: '', isAgent: false };
const organization = { id: '0199d3c4-7a10-7c3e-9f52-3b8e6a1d4c75', name: '디비길드' };
const bodyImage = {
  attachmentId: '0199d3c4-0000-7000-8000-000000000001',
  presignedUrl: 'https://cdn.example/body.png',
};
const representativeImage = {
  attachmentId: '0199d3c4-0000-7000-8000-000000000002',
  presignedUrl: 'https://cdn.example/representative.png',
};

const createPostWithBodyImage = (overrides: Partial<PostDetailResponse> = {}): PostDetailResponse => ({
  id: 'post-id',
  author,
  title: '본문에 이미지가 있는 글',
  content: `![본문 이미지](${bodyImage.attachmentId})`,
  readingMinutes: 1,
  status: 'PUBLISHED',
  tags: [],
  viewCount: 0,
  likeCount: 0,
  commentCount: 0,
  likeStatus: 'NONE',
  isRead: false,
  coauthors: [],
  canEdit: false,
  canDelete: false,
  attachmentPresignedUrls: [bodyImage],
  createdAt: '2026-11-13T00:00:00Z',
  updatedAt: '2026-11-13T00:00:00Z',
  ...overrides,
});

const renderPostCover = (post: PostDetailResponse) => {
  jest.mocked(useGetPostDetail).mockReturnValue({ data: post } as ReturnType<typeof useGetPostDetail>);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PostDetailView postId={post.id} />
    </QueryClientProvider>,
  );

  return screen.getByTestId('post-cover');
};

const getHueClasses = (cover: HTMLElement) =>
  [cover, ...cover.querySelectorAll('*')]
    .flatMap((element) => [...element.classList])
    .filter((className) => className.startsWith('from-hue-'));

describe('글 맨 위의 썸네일', () => {
  it('대표 이미지를 지정한 글은 그 이미지를 보이고 색과 글자는 두지 않는다', () => {
    const cover = renderPostCover(
      createPostWithBodyImage({
        organization,
        thumbnailAttachmentId: representativeImage.attachmentId,
        attachmentPresignedUrls: [bodyImage, representativeImage],
      }),
    );

    const [coverImage, ...otherImages] = cover.querySelectorAll('img');
    expect(decodeURIComponent(coverImage.src)).toContain(representativeImage.presignedUrl);
    expect(otherImages).toEqual([]);
    expect(getHueClasses(cover)).toEqual([]);
    expect(cover).toHaveTextContent(/^$/);
  });

  it.each([
    { postType: '조직', owner: '조직', postOrganization: organization, hueClass: 'from-hue-8', initial: '디' },
    { postType: '개인', owner: '작성자', postOrganization: undefined, hueClass: 'from-hue-3', initial: '하' },
  ])(
    '대표 이미지를 지정하지 않은 $postType 글은 본문에 이미지가 있어도 $owner의 색과 첫 글자를 보인다',
    ({ postOrganization, hueClass, initial }) => {
      const cover = renderPostCover(createPostWithBodyImage({ organization: postOrganization }));

      expect(getHueClasses(cover)).toEqual([hueClass]);
      expect(within(cover).getByText(initial)).toBeInTheDocument();
      expect(cover.querySelector('img')).not.toBeInTheDocument();
    },
  );
});
