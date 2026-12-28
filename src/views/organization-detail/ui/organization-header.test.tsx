import { render, screen } from '@testing-library/react';

import { createOrganization } from '@/entities/organization/testing/create-organization';
import { OrganizationHeader } from '@/views/organization-detail/ui/organization-header';

const VIEWER_ROLE_TEST_ID = 'organization-viewer-role';

describe('조직 화면의 머리', () => {
  it('가입 요청을 받는지, 팔로워가 몇 명인지, 내 역할이 무엇인지 보인다', () => {
    const { container } = render(
      <OrganizationHeader
        organization={createOrganization({
          isAcceptingJoinRequests: true,
          followerCount: 2310,
          viewerRole: 'ADMIN',
        })}
      />,
    );

    expect(container).toHaveTextContent('조직 블로그 · 가입 요청 받는 중');
    expect(container).toHaveTextContent('팔로워 2,310명');
    expect(screen.getByTestId(VIEWER_ROLE_TEST_ID)).toHaveTextContent(/^내 역할 관리자$/);
  });

  it('멤버에게는 멤버 배지를 보이고, 멤버가 아닌 사람에게는 배지를 보이지 않는다', () => {
    const { rerender } = render(<OrganizationHeader organization={createOrganization({ viewerRole: 'MEMBER' })} />);

    expect(screen.getByTestId(VIEWER_ROLE_TEST_ID)).toHaveTextContent(/^내 역할 멤버$/);

    rerender(<OrganizationHeader organization={createOrganization({ viewerRole: null })} />);

    expect(screen.queryByTestId(VIEWER_ROLE_TEST_ID)).not.toBeInTheDocument();
  });

  it('초대로만 가입하는 조직이라고 알리고, 소개가 없으면 소개 줄을 비워 두지 않고 뺀다', () => {
    const description = '운영 DB를 다루는 사람들이 모입니다';
    const { container, rerender } = render(<OrganizationHeader organization={createOrganization({ description })} />);

    expect(screen.getByText(description)).toBeInTheDocument();

    rerender(
      <OrganizationHeader organization={createOrganization({ isAcceptingJoinRequests: false, description: null })} />,
    );

    expect(container).toHaveTextContent('조직 블로그 · 초대로만 가입');
    expect(screen.queryByText(description)).not.toBeInTheDocument();
    expect(container.querySelector('p:empty')).not.toBeInTheDocument();
  });
});
