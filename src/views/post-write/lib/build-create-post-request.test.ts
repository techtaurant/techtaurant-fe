import { buildCreatePostRequest } from '@/views/post-write/lib/build-create-post-request';

it('본문에 글자로 적은 UUID는 저장 요청의 첨부 목록에 넣지 않는다', () => {
  const imageId = '550e8400-e29b-41d4-a716-446655440000';
  const content = `요청 6fa459ea-ee8a-4ca4-894e-db77e160355e가 실패했어요.\n\n![그림](${imageId})`;

  const request = buildCreatePostRequest(
    { categoryPath: '', content, tags: [], thumbnailAttachmentId: '', title: '로그 읽기' },
    'DRAFT',
  );

  expect(request.content).toBe(content);
  expect(request.attachmentIds).toEqual([imageId]);
});
