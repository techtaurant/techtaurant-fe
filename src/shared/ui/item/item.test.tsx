import { render, screen, within } from '@testing-library/react';
import Link from 'next/link';

import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/shared/ui/item';

const EPISODES = [
  { path: '/posts/1', title: '커넥션 풀이 마른 날', summary: '풀 크기를 늘리기 전에 본 것' },
  { path: '/posts/2', title: '인덱스를 지운 날', summary: '쓰지 않는 인덱스를 찾는 법' },
];

describe('ItemGroup', () => {
  it('링크 줄 둘을 넣으면 줄 둘짜리 목록으로 읽히고, 줄마다 제목과 설명을 품은 링크가 하나씩 있다', () => {
    render(
      <ItemGroup aria-label="회차 목록">
        {EPISODES.map(({ path, title, summary }) => (
          <div key={path} role="listitem">
            <Item render={<Link href={path} />}>
              <ItemContent>
                <ItemTitle>{title}</ItemTitle>
                <ItemDescription>{summary}</ItemDescription>
              </ItemContent>
            </Item>
          </div>
        ))}
      </ItemGroup>,
    );

    const rows = within(screen.getByRole('list', { name: '회차 목록' })).getAllByRole('listitem');
    expect(rows).toHaveLength(EPISODES.length);

    EPISODES.forEach(({ path, title, summary }, index) => {
      const rowLink = within(rows[index]).getByRole('link');
      expect(rowLink).toHaveAttribute('href', path);
      expect(within(rowLink).getByText(title)).toBeVisible();
      expect(within(rowLink).getByText(summary)).toBeVisible();
    });
  });
});
