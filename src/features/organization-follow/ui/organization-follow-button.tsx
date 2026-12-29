'use client';

import { useOrganizationFollow } from '@/features/organization-follow/model/use-organization-follow';
import { Button } from '@/shared/ui/button';

type Props = {
  organizationId: string;
  organizationName: string;
  isFollowing: boolean;
};

export function OrganizationFollowButton({ organizationId, organizationName, isFollowing }: Props) {
  const { isUpdating, toggleFollow } = useOrganizationFollow({ organizationId, organizationName, isFollowing });

  return (
    <Button
      variant="outline"
      aria-pressed={isFollowing}
      disabled={isUpdating}
      focusableWhenDisabled
      onClick={toggleFollow}
    >
      {isFollowing ? '팔로잉' : '팔로우'}
    </Button>
  );
}
