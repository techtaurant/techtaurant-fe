import { act } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import type { PostListItemResponse } from '@/shared/api/generated';
import { formatDisplayTime } from '@/shared/lib/format-date';
import { PostCard } from '@/widgets/post-card/ui/post-card';

const WRITTEN_AT = '2026-12-25T05:00:00Z';

const POST: PostListItemResponse = {
  id: '0b9f5c1e-3d2a-4c77-9a41-6f0e2d8b7c15',
  title: 'PostgreSQL 18의 비동기 I/O',
  content: '',
  readingMinutes: 0,
  thumbnailUrl: '',
  hasThumbnail: false,
  isRead: false,
  tags: [],
  viewCount: 0,
  likeCount: 0,
  commentCount: 0,
  seriesCount: 0,
  status: 'PUBLISHED',
  canEdit: false,
  canDelete: false,
  authorId: 'c7e2b4d8-1f69-4e03-8d5a-2b9c6a7f3e41',
  authorName: '김디비',
  authorProfileImageUrl: '',
  coauthors: [],
  createdAt: WRITTEN_AT,
  updatedAt: WRITTEN_AT,
};

describe('글 카드', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-25T05:00:30Z') });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('서버가 "방금 전"으로 그린 뒤 1분이 지나 브라우저가 이어받아도 하이드레이션 오류가 나지 않는다', async () => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(<PostCard post={POST} />);
    expect(container.querySelector('time')).toHaveTextContent('방금 전');

    jest.setSystemTime(new Date('2026-12-25T05:01:30Z'));
    expect(formatDisplayTime(WRITTEN_AT)).toBe('1분 전');
    const handleRecoverableError = jest.fn();
    await act(async () => {
      hydrateRoot(container, <PostCard post={POST} />, { onRecoverableError: handleRecoverableError });
    });

    expect(handleRecoverableError).not.toHaveBeenCalled();
  });
});
