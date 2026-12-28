import { render, screen } from '@testing-library/react';

import { PostDetailContainer } from '@/views/post-detail/ui/post-detail-container';
import { AppShell } from '@/widgets/app-shell';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/posts/post-id',
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/entities/user', () => ({ useGetMe: () => ({ data: undefined, isPending: true }) }));

describe('글 화면의 틀', () => {
  it('앱 셸 안에서 화면 낭독기가 찾는 본문 영역이 하나다', () => {
    render(
      <AppShell>
        <PostDetailContainer>글 본문</PostDetailContainer>
      </AppShell>,
    );

    expect(screen.getAllByRole('main')).toHaveLength(1);
  });
});
