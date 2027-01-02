import { render, screen } from '@testing-library/react';

import NotFound from '@/app/(main)/posts/[postId]/not-found';
import { ReactQueryProvider } from '@/shared/api/react-query-provider';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { AppShell } from '@/widgets/app-shell';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/posts/post-id',
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/entities/user', () => ({ useGetMe: () => ({ data: undefined, isPending: true }) }));

describe('없는 글 화면', () => {
  it('앱 셸 안에서 화면 낭독기가 찾는 본문 영역이 하나고, 그 안에 없는 글이라는 안내가 있다', () => {
    stubViewportWidth(1440);
    render(
      <ReactQueryProvider>
        <AppShell>
          <NotFound />
        </AppShell>
      </ReactQueryProvider>,
    );

    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByRole('main')).toHaveTextContent('글을 찾을 수 없어요');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('글을 찾을 수 없어요');
  });
});
