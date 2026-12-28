import { fireEvent, render, screen } from '@testing-library/react';

import { UserFollowList } from '@/views/user-detail/ui/user-follow-list';

describe('팔로워 목록', () => {
  it('목록을 불러오지 못한 화면에서 "다시 시도"를 누르면 목록을 다시 읽는다', () => {
    const refetchFollowers = jest.fn();
    render(
      <UserFollowList
        users={[]}
        isPending={false}
        isError
        emptyMessage="팔로워가 없습니다."
        onRetry={refetchFollowers}
        onUserClick={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));

    expect(refetchFollowers).toHaveBeenCalledTimes(1);
  });
});
