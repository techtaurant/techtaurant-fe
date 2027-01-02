import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

import { createNotification } from '@/entities/notification/testing/create-notification';
import { getMeQueryKey, getUserFollowingsQueryKey } from '@/entities/user';
import { ActivityRow } from '@/views/activity/ui/activity-row';

const renderRow = (notification: ReturnType<typeof createNotification>) => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(getMeQueryKey(), { data: { id: 'me' } });
  client.setQueryData(getUserFollowingsQueryKey('me'), { data: [] });
  return render(
    <QueryClientProvider client={client}>
      <ActivityRow notification={notification} isNew={!notification.readAt} />
    </QueryClientProvider>,
  );
};

describe('활동 행', () => {
  it('가입을 요청한 사람, 문구, 남긴 글, 장소와 시각을 보여 주고 요청 탭으로 연결한다', () => {
    const createdAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    renderRow(
      createNotification({
        type: 'ORGANIZATION_JOIN_REQUESTED',
        category: 'ORGANIZATION',
        actionText: '코틀린 서울에 가입을 요청했어요',
        contentPreview: '같이 공부하고 싶어요',
        placeText: '코틀린 서울',
        createdAt,
        arguments: [{ targetType: 'ORGANIZATION', targetId: 'seoul' }],
      }),
    );
    const row = screen.getByRole('listitem');
    expect(row).toHaveTextContent('하나 코틀린 서울에 가입을 요청했어요');
    expect(row).toHaveTextContent('같이 공부하고 싶어요');
    expect(row).toHaveTextContent('코틀린 서울 · 2시간 전');
    expect(screen.getByText('2시간 전', { selector: 'time' })).toHaveAttribute('datetime', createdAt);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/orgs/seoul?tab=requests');
    expect(screen.getByTestId('activity-type-badge')).toHaveAttribute('data-category', 'ORGANIZATION');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('장소와 본문이 없는 팔로우는 첫 줄과 시각만 보인다', () => {
    const notification = createNotification({ isRead: true, readAt: '2026-12-25T01:52:00Z' });
    renderRow(Object.assign(notification, { placeText: null, contentPreview: null }));
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent('하나 나를 팔로우해요');
    expect(link.querySelector('time')).toBeVisible();
    expect(link.querySelector('[data-slot="item-description"]')).toBeNull();
    expect(link).not.toHaveTextContent('·');
    expect(screen.getByTestId('activity-type-badge')).toHaveAttribute('data-category', 'FOLLOW');
  });

  it('이름, 문구와 본문에 든 태그를 글자로 보인다', () => {
    const text = '<b>굵게</b>';
    renderRow(
      createNotification({
        actor: { id: 'a', name: text, handle: 'a', isAgent: false },
        actionText: text,
        contentPreview: text,
      }),
    );
    expect(screen.getAllByText(text)).toHaveLength(3);
    expect(screen.getByRole('link').querySelector('b')).toBeNull();
  });

  it('모르는 분류도 종 아이콘과 같은 내용과 주소를 보인다', () => {
    const notification = createNotification();
    renderRow({ ...notification, category: 'FUTURE' as typeof notification.category });
    expect(screen.getByTestId('activity-type-badge').querySelector('.lucide-bell')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /하나 나를 팔로우해요/ })).toHaveAttribute(
      'href',
      `/users/${notification.actor?.id}`,
    );
  });
});
