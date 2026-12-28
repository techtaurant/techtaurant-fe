import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/shared/ui/command';

const POSTS = [
  { id: '0199cafe-7a10-7c3e-9f52-3b8e6a1d4c70', title: '리액트 상태 관리' },
  { id: '0199d3c4-1b22-7f08-8a41-5c9e7b2f6d13', title: '코틀린 코루틴' },
  { id: '0199e5a7-4c36-7d91-b2f8-6e0a8c3d5b24', title: '리액트 서버 컴포넌트' },
];

const renderPostPicker = () => {
  const pickPost = jest.fn();
  render(
    <Command label="연결할 글 검색">
      <CommandInput />
      <CommandList>
        <CommandEmpty>찾는 글이 없어요</CommandEmpty>
        <CommandGroup heading="등록된 글">
          {POSTS.map(({ id, title }) => (
            <CommandItem key={id} value={id} keywords={[title]} onSelect={() => pickPost(title)}>
              {title}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>,
  );

  return { pickPost };
};

const getSearchInput = () => screen.getByRole('combobox', { name: '연결할 글 검색' });

describe('Command', () => {
  it('글자를 넣으면 맞는 항목만 남고, 아래 방향키와 Enter로 두 번째 항목을 한 번 고른다', async () => {
    const user = userEvent.setup();
    const { pickPost } = renderPostPicker();

    await user.type(getSearchInput(), '리액트');

    const matchedTitles = screen.getAllByRole('option').map((option) => option.textContent);
    expect(matchedTitles).toEqual(['리액트 상태 관리', '리액트 서버 컴포넌트']);

    await user.keyboard('{ArrowDown}{Enter}');

    expect(pickPost.mock.calls).toEqual([['리액트 서버 컴포넌트']]);
  });

  it('제목의 글자로 찾으면 나오고, 제목에 없고 id에만 있는 글자로는 나오지 않는다', async () => {
    const user = userEvent.setup();
    renderPostPicker();

    await user.type(getSearchInput(), 'cafe');
    expect(screen.queryAllByRole('option')).toEqual([]);

    await user.clear(getSearchInput());
    await user.type(getSearchInput(), '코틀린');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['코틀린 코루틴']);
  });

  it('맞는 항목이 없으면 없다는 문구를 보인다', async () => {
    const user = userEvent.setup();
    renderPostPicker();

    await user.type(getSearchInput(), '파이썬');

    expect(screen.getByText('찾는 글이 없어요')).toBeVisible();
    expect(screen.queryAllByRole('option')).toEqual([]);
  });
});
