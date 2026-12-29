import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useSearchParams } from 'next/navigation';

import { getPostDetailQueryKey, useGetPostDetail } from '@/entities/post-detail';
import { PostLineLayer } from '@/features/post-line-comments/ui/post-line-layer';
import type { PostDetailResponse, PostLinesResponse } from '@/shared/api/generated';
import { highlightCode } from '@/shared/lib/markdown/highlight-code';
import { renderPostMarkdownWithSourceLines } from '@/shared/lib/markdown/render-post-markdown';

jest.mock('next/navigation', () => ({ useSearchParams: jest.fn() }));

const POST_ID = '01a2bdfe-702f-7635-b61e-303a708fcfbc';
const UPDATED_AT = '2026-12-13T00:02:00.419502Z';
const POST = {
  updatedAt: UPDATED_AT,
  content: `비동기 I/O를 켰어요.

- 첫째 항목
- 둘째 항목

~~~sql
SELECT 1;
SELECT 2;
~~~`,
};
const LINE_ID_WITHOUT_ELEMENT = '6345fb7a-1';
const POST_LINES: PostLinesResponse = {
  postUpdatedAt: UPDATED_AT,
  lines: [
    { id: 'a8ea50b2-1', lineNumber: 1, isCode: false },
    { id: '0c1f3e9d-1', lineNumber: 3, isCode: false },
    { id: '5b72d6aa-1', lineNumber: 4, isCode: false },
    { id: 'e4910c37-1', lineNumber: 7, isCode: true },
    { id: 'e4910c37-2', lineNumber: 8, isCode: true },
    { id: LINE_ID_WITHOUT_ELEMENT, lineNumber: 12, isCode: false },
  ],
};
const FOLDED_LINE_ID = '91be37f2-1';
const POST_WITH_FOLDS = {
  updatedAt: UPDATED_AT,
  content: `비동기 I/O를 켰어요.

<details>
<summary>바깥 접기</summary>

<details>
<summary>안쪽 접기</summary>

접힌 문단

</details>

</details>

<details>
<summary>다른 접기</summary>

다른 문단

</details>`,
};
const LINES_WITH_FOLDS: PostLinesResponse = {
  postUpdatedAt: UPDATED_AT,
  lines: [
    { id: 'a8ea50b2-1', lineNumber: 1, isCode: false },
    { id: FOLDED_LINE_ID, lineNumber: 9, isCode: false },
    { id: 'c60d8e15-1', lineNumber: 18, isCode: false },
  ],
};

const originalFetch = global.fetch;
const originalScrollIntoView = Element.prototype.scrollIntoView;
const scrollIntoView = jest.fn();
const fetchPostDetail = jest.fn<Pick<PostDetailResponse, 'content' | 'updatedAt'>, []>();
const fetchPostLines = jest.fn<PostLinesResponse, []>();

const createJsonResponse = (data: object) =>
  ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ status: 200, message: 'OK', data }),
  }) as unknown as Response;

function PostBody() {
  const { data: post } = useGetPostDetail(POST_ID);
  if (!post) return null;

  const { html } = renderPostMarkdownWithSourceLines(post.content, [], highlightCode);
  return <PostLineLayer postId={POST_ID} postUpdatedAt={post.updatedAt} content={html} />;
}

const openPost = (lineId: string) => {
  const searchParams = new URLSearchParams({ line: lineId }) as ReturnType<typeof useSearchParams>;
  jest.mocked(useSearchParams).mockReturnValue(searchParams);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <PostBody />
    </QueryClientProvider>,
  );

  return {
    container,
    readAgain: () =>
      act(async () => {
        await queryClient.invalidateQueries({ queryKey: getPostDetailQueryKey(POST_ID) });
      }),
  };
};

const readLines = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[data-line]'), (line) => [
    line.getAttribute('data-line'),
    line.textContent?.trim(),
  ]);

const waitForLines = (container: HTMLElement) => waitFor(() => expect(readLines(container)).not.toEqual([]));

const getSelectedLines = (container: HTMLElement) => Array.from(container.querySelectorAll('[data-selected]'));

const readOpenFolds = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('details[open] > summary'), (summary) => summary.textContent);

const passMoment = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)));

describe('줄 링크로 연 글', () => {
  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    fetchPostDetail.mockReset().mockReturnValue(POST);
    fetchPostLines.mockReset().mockReturnValue(POST_LINES);
    global.fetch = jest.fn(async (url) =>
      createJsonResponse(String(url).endsWith('/lines') ? fetchPostLines() : fetchPostDetail()),
    );
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView;
    global.fetch = originalFetch;
  });

  it('주소의 줄을 고른 것으로 표시하고 화면 가운데로 옮기며, 글이 고쳐져도 다시 옮기지 않는다', async () => {
    const { container, readAgain } = openPost('e4910c37-2');
    await waitForLines(container);

    expect(readLines(container)).toEqual([
      ['a8ea50b2-1', '비동기 I/O를 켰어요.'],
      ['0c1f3e9d-1', '첫째 항목'],
      ['5b72d6aa-1', '둘째 항목'],
      ['e4910c37-1', 'SELECT 1;'],
      ['e4910c37-2', 'SELECT 2;'],
    ]);
    const line = container.querySelector('[data-line="e4910c37-2"]');
    expect(getSelectedLines(container)).toEqual([line]);
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView.mock.contexts).toEqual([line]);
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));

    const editedAt = '2026-12-13T00:03:00.215785Z';
    fetchPostDetail.mockReturnValue({ content: `${POST.content}\n\n덧붙인 문단`, updatedAt: editedAt });
    fetchPostLines.mockReturnValue({ ...POST_LINES, postUpdatedAt: editedAt });
    await readAgain();
    await screen.findByText('덧붙인 문단');

    await waitFor(() => expect(getSelectedLines(container)).toHaveLength(1));
    expect(getSelectedLines(container)[0]).toHaveTextContent('SELECT 2;');
    await passMoment();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('옛 글과 옛 줄 목록에 없던 줄은, 둘 다 새로 읽어 나타나면 화면 가운데로 한 번 옮긴다', async () => {
    const { container, readAgain } = openPost('7d20c4be-1');
    await waitForLines(container);
    expect(getSelectedLines(container)).toEqual([]);

    const editedAt = '2026-12-13T00:03:00.215785Z';
    fetchPostDetail.mockReturnValue({ content: `${POST.content}\n\n덧붙인 문단`, updatedAt: editedAt });
    fetchPostLines.mockReturnValue({
      postUpdatedAt: editedAt,
      lines: [...POST_LINES.lines, { id: '7d20c4be-1', lineNumber: 11, isCode: false }],
    });
    await readAgain();

    await waitFor(() => expect(getSelectedLines(container)).toHaveLength(1));
    const [line] = getSelectedLines(container);
    expect(line).toHaveTextContent('덧붙인 문단');
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView.mock.contexts).toEqual([line]);
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));

    await readAgain();
    await passMoment();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('닫힌 접기 안의 줄은 그 줄을 감싼 접기만 펼친 뒤 옮기고, 독자가 다시 접으면 또 펼치지 않는다', async () => {
    fetchPostDetail.mockReturnValue(POST_WITH_FOLDS);
    fetchPostLines.mockReturnValue(LINES_WITH_FOLDS);
    const openFoldsWhenScrolled: (string | null)[][] = [];
    scrollIntoView.mockImplementation(() => openFoldsWhenScrolled.push(readOpenFolds(document.body)));
    const { container, readAgain } = openPost(FOLDED_LINE_ID);
    await waitForLines(container);
    await passMoment();

    expect(getSelectedLines(container)).toEqual([container.querySelector(`[data-line="${FOLDED_LINE_ID}"]`)]);
    expect(openFoldsWhenScrolled).toEqual([['바깥 접기', '안쪽 접기']]);

    container.querySelectorAll('details').forEach((fold) => (fold.open = false));
    const editedAt = '2026-12-13T00:03:00.215785Z';
    fetchPostDetail.mockReturnValue({ ...POST_WITH_FOLDS, updatedAt: editedAt });
    // 줄 목록이 한 번 더 옛것으로 오면 표시를 지웠다가 다시 붙인다.
    fetchPostLines
      .mockReturnValueOnce(LINES_WITH_FOLDS)
      .mockReturnValue({ ...LINES_WITH_FOLDS, postUpdatedAt: editedAt });
    await readAgain();
    await waitFor(() => expect(fetchPostLines).toHaveBeenCalledTimes(3));
    await passMoment();

    expect(getSelectedLines(container)).toHaveLength(1);
    expect(readOpenFolds(container)).toEqual([]);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('줄 목록을 받기 전에 독자가 화면을 움직였으면 줄을 표시만 하고, 접기를 펼치거나 옮기지 않는다', async () => {
    fetchPostDetail.mockReturnValue(POST_WITH_FOLDS);
    fetchPostLines.mockReturnValue(LINES_WITH_FOLDS);
    let sendPostLines = () => {};
    const postLinesSent = new Promise<void>((resolve) => (sendPostLines = resolve));
    global.fetch = jest.fn(async (url) => {
      if (!String(url).endsWith('/lines')) return createJsonResponse(fetchPostDetail());

      await postLinesSent;
      return createJsonResponse(fetchPostLines());
    });
    const { container } = openPost(FOLDED_LINE_ID);

    fireEvent.wheel(await screen.findByText('비동기 I/O를 켰어요.'));
    sendPostLines();
    await waitForLines(container);
    await passMoment();

    expect(getSelectedLines(container)).toEqual([container.querySelector(`[data-line="${FOLDED_LINE_ID}"]`)]);
    expect(readOpenFolds(container)).toEqual([]);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it.each([
    ['줄 목록에 없는 id', 'ffffffff-1'],
    ['줄 목록에는 있지만 본문에 그려지지 않은 줄의 id', LINE_ID_WITHOUT_ELEMENT],
    ['서버가 만들지 않는 모양의 id', '"]'],
  ])('본문에 없는 줄로 열면 아무 줄도 고르지 않고 화면을 옮기지 않는다: %s', async (_, lineId) => {
    const { container } = openPost(lineId);
    await waitForLines(container);
    await passMoment();

    expect(getSelectedLines(container)).toEqual([]);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('줄 목록과 글의 수정 시각이 다르면 글을 한 번 다시 읽고, 같아지면 줄을 표시한다', async () => {
    fetchPostDetail.mockReturnValueOnce({ ...POST, updatedAt: '2026-12-13T00:01:00.215785Z' });
    const { container } = openPost('a8ea50b2-1');

    await waitFor(() => expect(fetchPostDetail).toHaveBeenCalledTimes(2));
    await waitForLines(container);
    await passMoment();

    expect(getSelectedLines(container)).toEqual([container.querySelector('[data-line="a8ea50b2-1"]')]);
    expect(fetchPostDetail).toHaveBeenCalledTimes(2);
  });

  it('글을 다시 읽어도 수정 시각이 다르면 줄을 표시하지 않고 더 읽지 않는다', async () => {
    fetchPostDetail
      .mockReturnValueOnce({ ...POST, updatedAt: '2026-12-13T00:00:00.215785Z' })
      .mockReturnValue({ ...POST, updatedAt: '2026-12-13T00:01:00.215785Z' });
    const { container } = openPost('a8ea50b2-1');

    await waitFor(() => expect(fetchPostDetail).toHaveBeenCalledTimes(2));
    await passMoment();

    expect(fetchPostDetail).toHaveBeenCalledTimes(2);
    expect(readLines(container)).toEqual([]);
    expect(getSelectedLines(container)).toEqual([]);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
