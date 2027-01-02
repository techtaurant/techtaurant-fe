import { fireEvent, render, screen, within } from '@testing-library/react';

import { PostDetailActionBar } from '@/features/post-detail-interactions/ui/post-detail-action-bar';
import type { PostManageMenuProps } from '@/features/post-detail-interactions/ui/post-manage-menu';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

jest.mock('@/features/post-detail-interactions/ui/post-manage-menu', () => ({
  PostManageMenu: ({ post, onDeleted }: PostManageMenuProps) => (
    <button type="button" onClick={onDeleted}>
      {post.title} 관리
    </button>
  ),
}));

const POST: PostManageMenuProps['post'] = {
  id: 'post-id',
  title: '비동기 I/O 켜기',
  status: 'PUBLISHED',
  author: { id: 'author-id', name: '김디비', profileImageUrl: '', isAgent: false },
  canEdit: true,
  canDelete: true,
};

const writeText = jest.fn<Promise<void>, [string]>();
const onDeleted = jest.fn();

const renderActionBar = () => {
  render(
    <>
      <PostDetailActionBar post={POST} onDeleted={onDeleted}>
        <button type="button">추천</button>
      </PostDetailActionBar>
      <Toaster />
    </>,
  );

  return within(screen.getByRole('group', { name: '글 반응' }));
};

describe('글 반응 줄', () => {
  beforeEach(() => {
    stubViewportWidth(1440);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    writeText.mockReset().mockResolvedValue();
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
    // 띄운 토스트는 다음 테스트의 화면에도 남으므로 지운다.
    toast.dismiss();
  });

  it('받은 반응, "공유", 글 관리 메뉴만 차례로 보인다', () => {
    const actionBar = renderActionBar();

    const [reaction, share, manage, ...others] = actionBar.getAllByRole('button');
    expect(reaction).toHaveAccessibleName('추천');
    expect(share).toHaveAccessibleName('공유');
    expect(manage).toHaveAccessibleName('비동기 I/O 켜기 관리');
    expect(others).toEqual([]);

    fireEvent.click(manage);
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it('읽던 위치가 붙은 주소에서 "공유"를 눌러도 글 주소만 복사하고 알린다', async () => {
    window.history.replaceState(null, '', '/posts/post-id?target=comment&line=line-id#절');
    const actionBar = renderActionBar();

    fireEvent.click(actionBar.getByRole('button', { name: '공유' }));

    expect(await screen.findByText('글 링크를 복사했어요')).toBeInTheDocument();
    expect(writeText.mock.calls).toEqual([[`${window.location.origin}/posts/post-id`]]);
  });

  it('브라우저가 복사를 막으면 주소창에서 직접 복사하라고 알린다', async () => {
    writeText.mockRejectedValue(new DOMException('Write permission denied.', 'NotAllowedError'));
    const actionBar = renderActionBar();

    fireEvent.click(actionBar.getByRole('button', { name: '공유' }));

    expect(await screen.findByText('링크를 복사하지 못했어요. 주소창에서 직접 복사해 주세요')).toBeInTheDocument();
    expect(screen.queryByText('글 링크를 복사했어요')).not.toBeInTheDocument();
  });
});
