import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { OrganizationTabs } from '@/views/organization-detail/ui/organization-tabs';

const ORGANIZATION_ID = '01a2bde1-eca1-7b2e-90d1-22150c7d3917';
const ORGANIZATION_PATH = `/orgs/${ORGANIZATION_ID}`;

const mockPush = jest.fn();
let mockSearch = '';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

const originalFetch = global.fetch;

const createTabs = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <OrganizationTabs organizationId={ORGANIZATION_ID} />
  </QueryClientProvider>
);

const getSelectedTabNames = () => screen.queryAllByRole('tab', { selected: true }).map((tab) => tab.textContent);

describe('조직 화면의 탭', () => {
  beforeEach(() => {
    mockPush.mockReset();
    global.fetch = () => new Promise<Response>(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each([
    { search: '', tabName: '글' },
    { search: 'tab=series', tabName: '시리즈' },
    { search: 'tab=members', tabName: '멤버' },
    { search: 'tab=unknown', tabName: '글' },
  ])('주소의 값이 "$search"이면 "$tabName" 탭이 골라져 있다', ({ search, tabName }) => {
    mockSearch = search;
    render(createTabs());

    expect(getSelectedTabNames()).toEqual([tabName]);
  });

  it('탭을 누르면 스크롤은 그대로 두고 그 탭의 주소로 가며, 고른 카테고리는 주소에서 지운다', async () => {
    const user = userEvent.setup();
    mockSearch = 'tab=posts&category=java';
    const { rerender } = render(createTabs());
    expect(getSelectedTabNames()).toEqual(['글']);

    await user.click(screen.getByRole('tab', { name: '시리즈' }));
    expect(mockPush).toHaveBeenLastCalledWith(`${ORGANIZATION_PATH}?tab=series`, { scroll: false });

    mockSearch = 'tab=series';
    rerender(createTabs());
    await user.click(screen.getByRole('tab', { name: '글' }));
    expect(mockPush).toHaveBeenLastCalledWith(ORGANIZATION_PATH, { scroll: false });
  });
});
