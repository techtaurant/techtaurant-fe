import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { removeCachedPost } from '@/entities/post-list';
import { createPostListItem } from '@/entities/post-list/testing/create-post-list-item';
import { createSeriesDetail } from '@/entities/series/testing/create-series-detail';
import { createSeriesListItem } from '@/entities/series/testing/create-series-list-item';
import type { SeriesDetailResponse, SeriesListItemResponse } from '@/shared/api/generated';
import { OrganizationSeriesList } from '@/views/organization-detail/ui/organization-series-list';

const EMPTY_TITLE = '아직 시리즈가 없어요';
const LOAD_ERROR_TITLE = '시리즈를 불러오지 못했어요.';

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

const respondWith = (data: SeriesListItemResponse[] | SeriesDetailResponse) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, data, message: 'OK' }),
  }) as unknown as Response;

const respondWithFailure = (httpStatus = 500, customStatusCode = 998) =>
  ({
    ok: false,
    status: httpStatus,
    json: async () => ({ status: customStatusCode, data: null, message: '실패' }),
  }) as unknown as Response;

const SERIES_LIST_PATH = '/open-api/organizations/org-1/series';
const getSeriesDetailPath = (seriesId: string) => `/open-api/series/${seriesId}`;

const getPath = (url: Parameters<typeof fetch>[0]) => new URL(String(url), 'https://api.example.com').pathname;
const getRequestedPaths = () => fetchMock.mock.calls.map(([url]) => getPath(url));

const respondByPath = (responses: Record<string, () => Response>) => {
  fetchMock.mockImplementation(async (url) => responses[getPath(url)]());
};

const findTile = (seriesTitle: string) => screen.findByRole('button', { name: new RegExp(`^${seriesTitle}`) });

const renderSeriesList = (queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })) =>
  render(
    <QueryClientProvider client={queryClient}>
      <OrganizationSeriesList organizationId="org-1" />
    </QueryClientProvider>,
  );

describe('조직 시리즈 목록', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('시리즈 목록 재시도 중에는 한 번만 요청하고 다시 실패해도 같은 버튼에 초점이 남는다', async () => {
    const user = userEvent.setup();
    const retry = Promise.withResolvers<Response>();
    fetchMock.mockResolvedValueOnce(respondWithFailure()).mockReturnValueOnce(retry.promise);
    renderSeriesList();
    const button = await screen.findByRole('button', { name: '다시 시도' });
    button.focus();
    await user.keyboard('{Enter}{Enter}');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await act(async () => retry.resolve(respondWithFailure()));
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
    expect(screen.getByRole('button', { name: '다시 시도' })).toBe(button);
    expect(button).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('회차 재시도 중에는 한 번만 요청하고 다시 실패해도 같은 버튼에 초점이 남는다', async () => {
    const user = userEvent.setup();
    const retry = Promise.withResolvers<Response>();
    fetchMock.mockResolvedValueOnce(respondWith([createSeriesListItem({ title: '운영 DB 일지' })]));
    fetchMock.mockResolvedValueOnce(respondWithFailure()).mockReturnValueOnce(retry.promise);
    renderSeriesList();
    await user.click(await findTile('운영 DB 일지'));
    const button = await screen.findByRole('button', { name: '다시 시도' });
    button.focus();
    await user.keyboard('{Enter}{Enter}');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await act(async () => retry.resolve(respondWithFailure()));
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
    expect(screen.getByRole('button', { name: '다시 시도' })).toBe(button);
    expect(button).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('시리즈의 제목과 글 수를 받은 순서대로 보인다', async () => {
    fetchMock.mockResolvedValue(
      respondWith([
        createSeriesListItem({ id: 'series-1', title: '운영 DB 일지', postCount: 2 }),
        createSeriesListItem({ id: 'series-2', title: 'JVM 혼자 공부하기', postCount: 0 }),
      ]),
    );
    renderSeriesList();

    const tiles = await screen.findAllByRole('listitem');
    expect(screen.getByRole('list', { name: '조직 시리즈' })).toBeInTheDocument();
    expect(tiles.map((tile) => tile.textContent)).toEqual(['운영 DB 일지2편', 'JVM 혼자 공부하기0편']);
  });

  it('시리즈가 하나도 없으면 없다고 안내한다', async () => {
    fetchMock.mockResolvedValue(respondWith([]));
    renderSeriesList();

    expect(await screen.findByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '조직 시리즈' })).not.toBeInTheDocument();
  });

  it('시리즈를 불러오지 못하면 실패했다고 알리고, 다시 시도를 누르면 다시 읽어 보인다', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(respondWithFailure());
    fetchMock.mockResolvedValueOnce(respondWith([createSeriesListItem({ title: '운영 DB 일지' })]));
    renderSeriesList();

    expect(await screen.findByText(LOAD_ERROR_TITLE)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByText('운영 DB 일지')).toBeInTheDocument();
    expect(screen.queryByText(LOAD_ERROR_TITLE)).not.toBeInTheDocument();
  });

  it('한 번에 한 시리즈만 펼치고, 펼친 타일을 다시 누르면 접는다', async () => {
    const user = userEvent.setup();
    respondByPath({
      [SERIES_LIST_PATH]: () =>
        respondWith([
          createSeriesListItem({ id: 'series-1', title: '운영 DB 일지' }),
          createSeriesListItem({ id: 'series-2', title: 'JVM 혼자 공부하기' }),
        ]),
      [getSeriesDetailPath('series-1')]: () => respondWith(createSeriesDetail({ id: 'series-1' })),
      [getSeriesDetailPath('series-2')]: () => respondWith(createSeriesDetail({ id: 'series-2' })),
    });
    renderSeriesList();
    const firstTile = await findTile('운영 DB 일지');
    const secondTile = await findTile('JVM 혼자 공부하기');

    await user.click(firstTile);
    expect(firstTile).toHaveAttribute('aria-expanded', 'true');
    expect(secondTile).toHaveAttribute('aria-expanded', 'false');

    await user.click(secondTile);
    expect(firstTile).toHaveAttribute('aria-expanded', 'false');
    expect(firstTile).not.toHaveAttribute('aria-controls');
    expect(secondTile).toHaveAttribute('aria-expanded', 'true');
    const openPanels = screen.getAllByRole('region');
    expect(openPanels).toEqual([screen.getByRole('region', { name: 'JVM 혼자 공부하기' })]);
    expect(secondTile).toHaveAttribute('aria-controls', openPanels[0].id);

    await user.click(secondTile);
    expect(secondTile).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('시리즈를 펼치면 그때 회차를 불러, 담은 순서대로 번호와 글 링크를 보인다', async () => {
    const user = userEvent.setup();
    respondByPath({
      [SERIES_LIST_PATH]: () =>
        respondWith([
          createSeriesListItem({ id: 'series-1', title: '운영 DB 일지', postCount: 2, creatorName: '김디비' }),
        ]),
      [getSeriesDetailPath('series-1')]: () =>
        respondWith(
          createSeriesDetail({
            id: 'series-1',
            posts: [
              createPostListItem({ id: 'post-b', title: '커넥션 풀', readingMinutes: 7 }),
              createPostListItem({ id: 'post-a', title: 'autovacuum', readingMinutes: 3 }),
            ],
          }),
        ),
    });
    renderSeriesList();
    const tile = await findTile('운영 DB 일지');
    expect(tile).toHaveTextContent('2편');
    expect(getRequestedPaths()).toEqual([SERIES_LIST_PATH]);

    await user.click(tile);

    const panel = screen.getByRole('region', { name: '운영 DB 일지' });
    expect(panel).toHaveTextContent('김디비 님이 만든 시리즈 · 2편');
    const episodeList = await within(panel).findByRole('list', { name: '운영 DB 일지 회차' });
    const [firstEpisode, secondEpisode, ...restEpisodes] = within(episodeList).getAllByRole('listitem');
    expect(restEpisodes).toEqual([]);
    expect(firstEpisode).toHaveTextContent(/^1커넥션 풀.* · 7분 읽기$/);
    expect(secondEpisode).toHaveTextContent(/^2autovacuum.* · 3분 읽기$/);
    expect(within(firstEpisode).getByRole('link')).toHaveAttribute('href', '/posts/post-b');
    expect(within(secondEpisode).getByRole('link')).toHaveAttribute('href', '/posts/post-a');
    expect(getRequestedPaths()).toEqual([SERIES_LIST_PATH, getSeriesDetailPath('series-1')]);
  });

  it('보이는 글이 없는 시리즈를 펼치면 담은 글이 없다고 안내한다', async () => {
    const user = userEvent.setup();
    respondByPath({
      [SERIES_LIST_PATH]: () => respondWith([createSeriesListItem({ id: 'series-1', title: '운영 DB 일지' })]),
      [getSeriesDetailPath('series-1')]: () => respondWith(createSeriesDetail({ id: 'series-1', posts: [] })),
    });
    renderSeriesList();

    await user.click(await findTile('운영 DB 일지'));

    const panel = screen.getByRole('region', { name: '운영 DB 일지' });
    expect(await within(panel).findByText('아직 담은 글이 없어요')).toBeInTheDocument();
    expect(panel).toHaveTextContent('0편');
  });

  it('회차를 불러오지 못하면 펼친 자리에서 알리고, 다시 시도를 누르면 회차를 보인다', async () => {
    const user = userEvent.setup();
    let respondToDetail = respondWithFailure;
    respondByPath({
      [SERIES_LIST_PATH]: () => respondWith([createSeriesListItem({ id: 'series-1', title: '운영 DB 일지' })]),
      [getSeriesDetailPath('series-1')]: () => respondToDetail(),
    });
    renderSeriesList();

    await user.click(await findTile('운영 DB 일지'));
    const panel = screen.getByRole('region', { name: '운영 DB 일지' });
    expect(await within(panel).findByText('회차를 불러오지 못했어요.')).toBeInTheDocument();

    respondToDetail = () => respondWith(createSeriesDetail({ posts: [createPostListItem({ title: '커넥션 풀' })] }));
    await user.click(within(panel).getByRole('button', { name: '다시 시도' }));
    expect(await within(panel).findByRole('link', { name: /커넥션 풀/ })).toBeInTheDocument();
  });

  it('펼친 시리즈가 그사이 지워졌으면 접고 목록을 다시 읽는다', async () => {
    const user = userEvent.setup();
    const remainingSeries = createSeriesListItem({ id: 'series-2', title: 'JVM 혼자 공부하기' });
    let organizationSeries = [createSeriesListItem({ id: 'series-1', title: '운영 DB 일지' }), remainingSeries];
    respondByPath({
      [SERIES_LIST_PATH]: () => respondWith(organizationSeries),
      [getSeriesDetailPath('series-1')]: () => respondWithFailure(404, 10001),
    });
    renderSeriesList();
    const deletedSeriesTile = await findTile('운영 DB 일지');
    organizationSeries = [remainingSeries];

    await user.click(deletedSeriesTile);

    await waitFor(() => expect(deletedSeriesTile).not.toBeInTheDocument());
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(await findTile('JVM 혼자 공부하기')).toBeInTheDocument();
  });

  it('지운 글은 회차를 다시 읽은 응답이 오기 전에도 다시 펼친 자리에 없다', async () => {
    const user = userEvent.setup();
    const posts = [
      createPostListItem({ id: 'deleted-id', title: '지운 회차' }),
      createPostListItem({ id: 'other-id', title: '남은 회차' }),
    ];
    respondByPath({
      [SERIES_LIST_PATH]: () => respondWith([createSeriesListItem({ id: 'series-1', title: '운영 DB 일지' })]),
      [getSeriesDetailPath('series-1')]: () => respondWith(createSeriesDetail({ id: 'series-1', posts })),
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderSeriesList(queryClient);
    const tile = await findTile('운영 DB 일지');
    await user.click(tile);
    expect(await screen.findByRole('link', { name: /지운 회차/ })).toBeInTheDocument();
    await user.click(tile);
    fetchMock.mockReturnValue(new Promise(() => {}));

    void removeCachedPost(queryClient, 'deleted-id');
    await user.click(tile);

    expect(screen.getByRole('link', { name: /남은 회차/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /지운 회차/ })).not.toBeInTheDocument();
  });
});
