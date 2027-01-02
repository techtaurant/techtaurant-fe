import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getMessagesQueryKey } from '@/entities/message';
import { getPostDetailQueryKey } from '@/entities/post-detail';
import { getPostListQueryKey } from '@/entities/post-list';
import { getSearchPostListQueryKey, getSearchSummaryQueryKey, getSearchUserListQueryKey } from '@/entities/search';
import { getUserProfileQueryKey, useGetMe } from '@/entities/user';
import { PostManageMenu, type PostManageMenuProps } from '@/features/post-detail-interactions/ui/post-manage-menu';
import { getGetOrganizationPostsApiInfiniteQueryKey, getGetSeriesDetailApiQueryKey } from '@/shared/api/generated';
import { stubViewportWidth } from '@/shared/lib/stub-viewport-width';
import { toast, Toaster } from '@/shared/ui/toast';

jest.mock('@/entities/user/api/use-get-me', () => ({ useGetMe: jest.fn() }));

type Post = PostManageMenuProps['post'];

const MY_POST: Post = {
  id: 'post-id',
  title: '비동기 I/O 켜기',
  status: 'PUBLISHED',
  author: { id: 'my-id', name: '박자바', profileImageUrl: '', isAgent: false },
  organization: undefined,
  canEdit: true,
  canDelete: true,
};
const AUTHOR = { id: 'author-id', name: '김디비', profileImageUrl: '', isAgent: false };
const ORGANIZATION = { id: 'organization-id', name: '운영 DB 길드' };
const ADMIN_POST: Post = { ...MY_POST, author: AUTHOR, organization: ORGANIZATION, canEdit: false };
const AGENT_POST: Post = { ...MY_POST, author: { ...AUTHOR, isAgent: true } };

const SEARCH_QUERY_KEY = getSearchPostListQueryKey({ keyword: '인덱스', size: 20 });
const USER_SEARCH_QUERY_KEY = getSearchUserListQueryKey({ keyword: '김', size: 20 });
const SUMMARY_QUERY_KEY = getSearchSummaryQueryKey('인덱스');
const ORGANIZATION_POSTS_QUERY_KEY = getGetOrganizationPostsApiInfiniteQueryKey('organization-id');
const SERIES_DETAIL_QUERY_KEY = getGetSeriesDetailApiQueryKey('series-id');
const DELETE_FAILED_MESSAGE = '글을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.';

const originalFetch = global.fetch;
const fetchMock = jest.fn();
const onDeleted = jest.fn();

const createResponse = (status: number) => ({
  ok: status < 400,
  status,
  headers: new Headers({ 'content-type': 'application/json' }),
  json: async () => ({ status, message: '', data: null }),
});

const getSentRequests = () => {
  return fetchMock.mock.calls.map(([url, init]) => [new URL(url, 'http://api').pathname, init.method, init.body]);
};

const renderMenu = (post: Post) => {
  const queryClient = new QueryClient();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <PostManageMenu post={post} onDeleted={onDeleted} />
      <Toaster />
    </QueryClientProvider>,
  );

  return { ...view, queryClient, user: userEvent.setup() };
};

const openMenu = async (post: Post) => {
  const view = renderMenu(post);
  await view.user.click(screen.getByRole('button', { name: '글 관리' }));

  return { ...view, menu: within(await screen.findByRole('menu')) };
};

const openDeleteDialog = async (post: Post, itemName = '글 삭제') => {
  const view = await openMenu(post);
  await view.user.click(view.menu.getByRole('menuitem', { name: itemName }));
  const dialog = await screen.findByRole('alertdialog', { name: '이 글을 삭제할까요?' });

  return { ...view, dialog, deleteButton: within(dialog).getByRole('button', { name: '삭제' }) };
};

describe('글 관리 메뉴', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    stubViewportWidth(1440);
    jest.mocked(useGetMe).mockReturnValue({ data: { id: 'my-id' } } as ReturnType<typeof useGetMe>);
    fetchMock.mockReset().mockResolvedValue(createResponse(204));
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    // 띄운 토스트는 다음 테스트의 화면에도 남으므로 지운다.
    toast.dismiss();
  });

  it.each([
    { viewer: '공개 글의 작성자', post: MY_POST, items: ['글 수정', '비공개로 전환', '글 삭제'] },
    {
      viewer: '비공개 글의 작성자',
      post: { ...MY_POST, status: 'PRIVATE' as const },
      items: ['글 수정', '공개로 전환', '글 삭제'],
    },
    {
      viewer: '조직에 발행한 작성자',
      post: { ...MY_POST, organization: ORGANIZATION },
      items: ['글 수정', '비공개로 전환', '글 삭제'],
    },
    { viewer: '공동 저자', post: { ...AGENT_POST, canDelete: false }, items: ['글 수정'] },
    { viewer: '남의 조직 글을 보는 조직 관리자', post: ADMIN_POST, items: ['관리자로 글 삭제'] },
    { viewer: '내 에이전트가 쓴 개인 글의 운영자', post: AGENT_POST, items: ['글 수정', '비공개로 전환', '글 삭제'] },
    {
      viewer: '공동 저자인 조직 관리자',
      post: { ...ADMIN_POST, canEdit: true },
      items: ['글 수정', '비공개로 전환', '관리자로 글 삭제'],
    },
  ])('$viewer에게는 할 수 있는 일만 차례로 보인다', async ({ post, items }) => {
    const { menu } = await openMenu(post);

    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(items);
    if (post.canEdit) {
      expect(menu.getByRole('menuitem', { name: '글 수정' })).toHaveAttribute('href', '/write?postId=post-id');
    }
  });

  it('조직을 떠난 작성자에게는 "글 관리" 버튼이 없다', () => {
    renderMenu({ ...MY_POST, organization: ORGANIZATION, canEdit: false, canDelete: false });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each([
    { status: 'PUBLISHED', itemName: '비공개로 전환', nextStatus: 'PRIVATE', message: '비공개로 전환했어요.' },
    { status: 'PRIVATE', itemName: '공개로 전환', nextStatus: 'PUBLISHED', message: '공개로 전환했어요.' },
  ] as const)('"$itemName"을 누르면 알리고 글 상세, 목록, 검색 결과, 대화를 다시 읽는다', async (visibility) => {
    fetchMock.mockResolvedValue(createResponse(200));
    const { menu, queryClient, user } = await openMenu({ ...MY_POST, status: visibility.status });
    queryClient.setQueryData(getPostDetailQueryKey('post-id'), {});
    queryClient.setQueryData(getPostListQueryKey(), {});
    queryClient.setQueryData(SEARCH_QUERY_KEY, {});
    queryClient.setQueryData(USER_SEARCH_QUERY_KEY, {});
    queryClient.setQueryData(ORGANIZATION_POSTS_QUERY_KEY, {});
    queryClient.setQueryData(SERIES_DETAIL_QUERY_KEY, {});
    queryClient.setQueryData(getMessagesQueryKey(), []);
    queryClient.setQueryData(SUMMARY_QUERY_KEY, {});

    await user.click(menu.getByRole('menuitem', { name: visibility.itemName }));

    expect(await screen.findByText(visibility.message)).toBeInTheDocument();
    expect(getSentRequests()).toEqual([
      ['/api/posts/post-id', 'PATCH', JSON.stringify({ status: visibility.nextStatus })],
    ]);
    expect(queryClient.getQueryState(getPostDetailQueryKey('post-id'))?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(getPostListQueryKey())?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(SEARCH_QUERY_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(USER_SEARCH_QUERY_KEY)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(ORGANIZATION_POSTS_QUERY_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(SERIES_DETAIL_QUERY_KEY)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryData(getMessagesQueryKey())).toBeUndefined();
    // 떠난 검색 화면의 묶음은 옛 글이 남지 않게 비운다.
    expect(queryClient.getQueryData(SUMMARY_QUERY_KEY)).toBeUndefined();
  });

  it('공개 범위를 바꾸지 못하면 알리고, 바꿨다고 하지 않는다', async () => {
    fetchMock.mockResolvedValue(createResponse(500));
    const { menu, queryClient, user } = await openMenu(MY_POST);
    queryClient.setQueryData(getPostDetailQueryKey('post-id'), {});

    await user.click(menu.getByRole('menuitem', { name: '비공개로 전환' }));

    expect(await screen.findByText('전환하지 못했어요. 잠시 후 다시 시도해주세요.')).toBeInTheDocument();
    expect(screen.queryByText('비공개로 전환했어요.')).not.toBeInTheDocument();
    expect(queryClient.getQueryState(getPostDetailQueryKey('post-id'))?.isInvalidated).toBe(false);
  });

  it.each([
    {
      viewer: '작성자',
      post: MY_POST,
      itemName: '글 삭제',
      notice: '',
      message: '글을 삭제했어요',
    },
    {
      viewer: '내 에이전트가 쓴 개인 글의 운영자',
      post: AGENT_POST,
      itemName: '글 삭제',
      notice: '',
      message: '글을 삭제했어요',
    },
    {
      viewer: '조직 관리자',
      post: ADMIN_POST,
      itemName: '관리자로 글 삭제',
      notice: ' 조직 관리자로 삭제하면 작성자 김디비님에게 알림이 가요.',
      message: '글을 삭제하고 김디비님에게 알렸어요',
    },
  ])('$viewer에게 제목과 결과를 보여 확인받고 지운다', async ({ post, itemName, notice, message }) => {
    const { deleteButton, dialog, user } = await openDeleteDialog(post, itemName);

    expect(within(dialog).getByTestId('delete-post-title')).toHaveTextContent(/^비동기 I\/O 켜기$/);
    expect(dialog).toHaveAccessibleDescription(
      `글과 이 글의 대화가 모든 화면에서 사라지고, 되돌릴 수 없어요.${notice}`,
    );
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(deleteButton);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(getSentRequests()).toEqual([['/api/posts/post-id', 'DELETE', undefined]]);
    expect(onDeleted).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('지우지 못하면 알리고 확인 창을 열어 둔다. 다시 눌러 지울 수 있다', async () => {
    fetchMock.mockResolvedValueOnce(createResponse(500));
    const { deleteButton, dialog, user } = await openDeleteDialog(MY_POST);

    await user.click(deleteButton);

    expect(await screen.findByText(DELETE_FAILED_MESSAGE)).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(dialog).toBeInTheDocument();

    await user.click(deleteButton);

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  });

  it('지우는 동안에는 또 보내지 않고, 창이 닫히지 않으며, 포커스가 "삭제"에 남는다', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    const { deleteButton, dialog, user } = await openDeleteDialog(MY_POST);
    deleteButton.focus();

    act(() => {
      deleteButton.click();
      deleteButton.click();
    });
    await waitFor(() => expect(deleteButton).toHaveAttribute('aria-disabled', 'true'));
    await user.keyboard('{Enter}{Escape}');
    await user.click(within(dialog).getByRole('button', { name: '취소' }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(dialog).toBeInTheDocument();
    expect(deleteButton).toHaveFocus();
  });

  it.each([{ place: '글 화면에 있으면' }, { place: '지우는 동안 화면을 떠났어도', isLeaving: true }])(
    '$place 화면에 알리고, 지운 글을 보이던 조회를 정리한다',
    async ({ isLeaving }) => {
      let finishDeleting = () => {};
      fetchMock.mockReturnValue(
        new Promise((resolve) => {
          finishDeleting = () => resolve(createResponse(204));
        }),
      );
      const { deleteButton, queryClient, unmount, user } = await openDeleteDialog(ADMIN_POST, '관리자로 글 삭제');
      queryClient.setQueryData(getPostDetailQueryKey('post-id'), {});
      queryClient.setQueryData(getPostListQueryKey(), { pages: [{ data: { content: [{ id: 'post-id' }] } }] });
      queryClient.setQueryData(SEARCH_QUERY_KEY, { pages: [{ data: { content: [{ id: 'post-id' }] } }] });
      queryClient.setQueryData(ORGANIZATION_POSTS_QUERY_KEY, { pages: [{ data: { content: [{ id: 'post-id' }] } }] });
      queryClient.setQueryData(SERIES_DETAIL_QUERY_KEY, {
        data: { posts: [{ id: 'post-id' }], postRanks: [{ postId: 'post-id' }] },
      });
      queryClient.setQueryData(getMessagesQueryKey(), [{ post: { id: 'post-id' } }]);
      queryClient.setQueryData(getUserProfileQueryKey('author-id'), {});
      queryClient.setQueryData(USER_SEARCH_QUERY_KEY, {});
      queryClient.setQueryData(SUMMARY_QUERY_KEY, {
        data: { posts: { totalCount: 1, content: [{ id: 'post-id' }] }, messages: { totalCount: 0, content: [] } },
      });
      await user.click(deleteButton);
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());

      if (isLeaving) unmount();
      finishDeleting();

      await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
      expect(queryClient.getQueryState(getPostDetailQueryKey('post-id'))).toBeUndefined();
      await waitFor(() => {
        expect(queryClient.getQueryData(getPostListQueryKey())).toEqual({ pages: [{ data: { content: [] } }] });
        expect(queryClient.getQueryData(SEARCH_QUERY_KEY)).toEqual({ pages: [{ data: { content: [] } }] });
        expect(queryClient.getQueryData(ORGANIZATION_POSTS_QUERY_KEY)).toEqual({ pages: [{ data: { content: [] } }] });
        expect(queryClient.getQueryData(SERIES_DETAIL_QUERY_KEY)).toEqual({ data: { posts: [], postRanks: [] } });
        expect(queryClient.getQueryData(getMessagesQueryKey())).toBeUndefined();
        expect(queryClient.getQueryData(SUMMARY_QUERY_KEY)).toBeUndefined();
        expect(queryClient.getQueryState(getUserProfileQueryKey('author-id'))?.isInvalidated).toBe(true);
      });
      // 글이 지워져도 사람 검색의 줄은 달라지지 않는다.
      expect(queryClient.getQueryState(USER_SEARCH_QUERY_KEY)?.isInvalidated).toBe(false);
    },
  );

  it('취소하면 지우지 않고 포커스가 "글 관리"로 돌아온다', async () => {
    const { dialog, user } = await openDeleteDialog(MY_POST);

    await user.click(within(dialog).getByRole('button', { name: '취소' }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: '글 관리' })).toHaveFocus());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
