import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMeQueryKey } from '@/entities/user';
import { createUserProfile } from '@/entities/user/testing/create-user-profile';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { ModalProvider } from '@/shared/ui/modal';
import { UserProfileHeader } from '@/views/user-detail/ui/user-profile-header';

jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn() }) }));

const renderHeader = (overrides: Parameters<typeof createUserProfile>[0], queryClient = new QueryClient()) =>
  render(
    <QueryClientProvider client={queryClient}>
      <ModalProvider>
        <UserProfileHeader profile={createUserProfile(overrides)} />
      </ModalProvider>
    </QueryClientProvider>,
  );

describe('프로필 머리', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    stubViewportWidth(1440);
    // 머리는 받은 프로필만으로 그려야 하므로 다른 조회에는 답하지 않는다.
    global.fetch = () => new Promise<Response>(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('이름과 "@아이디"를 보인다', () => {
    renderHeader({ name: '김하나', handle: 'hana.dev' });

    expect(screen.getByRole('heading', { level: 1, name: '김하나' })).toBeInTheDocument();
    expect(screen.getByText('@hana.dev')).toBeInTheDocument();
  });

  it('소개는 쓴 줄바꿈 그대로 보이고, 소개가 없으면 그 문단이 없다', () => {
    const { container: headerWithBio } = renderHeader({ bio: 'DB와 로그를 봅니다\n커피도 봅니다' });
    const { container: headerWithoutBio } = renderHeader({ bio: null });

    const bioParagraph = [...headerWithBio.querySelectorAll('p')].find(
      ({ textContent }) => textContent === 'DB와 로그를 봅니다\n커피도 봅니다',
    );
    expect(bioParagraph).toHaveClass('whitespace-pre-wrap');
    expect(headerWithoutBio.querySelectorAll('p')).toHaveLength(headerWithBio.querySelectorAll('p').length - 1);
  });

  it('팔로워 수를 쉼표를 넣어 보이고, 누르면 팔로워 창이 열린다', async () => {
    const user = userEvent.setup();
    renderHeader({ name: '김하나', followerCount: 1234 });
    expect(screen.getByTestId('profile-follower-count')).toHaveTextContent(/^팔로워 1,234명$/);

    await user.click(screen.getByRole('button', { name: '김하나 님의 팔로워 1,234명 보기' }));

    const followDialog = await screen.findByRole('dialog', { name: '팔로우' });
    expect(within(followDialog).getByRole('tab', { name: /^팔로워/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('내 프로필에만 "프로필 편집"이 있고, 다른 사람의 프로필에는 "더 보기"와 팔로우가 있다', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData(getMeQueryKey(), { data: { id: 'my-id', name: '김하나' } });
    const { container: myHeader } = renderHeader({ id: 'my-id' }, queryClient);
    const { container: otherHeader } = renderHeader({ id: 'other-id' }, queryClient);

    const getActionNames = (header: HTMLElement) =>
      within(header)
        .getAllByRole('button', { name: /^(프로필 편집|더 보기|팔로우|차단)$/ })
        .map((button) => button.getAttribute('aria-label') ?? button.textContent);
    expect(getActionNames(otherHeader)).toEqual(['더 보기', '팔로우']);
    expect(getActionNames(myHeader)).toEqual(['프로필 편집']);
  });
});
