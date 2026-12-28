import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

describe('Tabs', () => {
  it('오른쪽 방향키는 다음 탭으로 포커스만 옮기고, Enter를 눌러야 그 탭이 열린다', async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="posts">
        <TabsList aria-label="조직 화면">
          <TabsTrigger value="posts">글</TabsTrigger>
          <TabsTrigger value="members">멤버</TabsTrigger>
          <TabsTrigger value="about">소개</TabsTrigger>
        </TabsList>
        <TabsContent value="posts">글 목록</TabsContent>
        <TabsContent value="members">멤버 목록</TabsContent>
        <TabsContent value="about">조직 소개</TabsContent>
      </Tabs>,
    );
    const postsTab = screen.getByRole('tab', { name: '글' });
    const membersTab = screen.getByRole('tab', { name: '멤버' });

    await user.tab();
    expect(postsTab).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(membersTab).toHaveFocus();
    expect(postsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('글 목록');

    await user.keyboard('{Enter}');
    expect(membersTab).toHaveAttribute('aria-selected', 'true');
    expect(postsTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('멤버 목록');
  });

  it('모양을 고르지 않아도 늘 밑줄 모양이다', () => {
    render(
      <Tabs defaultValue="posts">
        <TabsList>
          <TabsTrigger value="posts">글</TabsTrigger>
        </TabsList>
      </Tabs>,
    );

    expect(screen.getByRole('tablist')).toHaveAttribute('data-variant', 'line');
  });
});
