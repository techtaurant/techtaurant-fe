import { ORGANIZATION_ROLE_LABELS } from '@/entities/organization';
import type { OrganizationResponseViewerRole } from '@/shared/api/generated';
import { Badge } from '@/shared/ui/badge';

export function OrganizationViewerRoleBadge({ viewerRole }: { viewerRole: OrganizationResponseViewerRole }) {
  return (
    <Badge variant="secondary" data-testid="organization-viewer-role">
      <span className="sr-only">내 역할 </span>
      {ORGANIZATION_ROLE_LABELS[viewerRole]}
    </Badge>
  );
}

export function OrganizationFollowerCount({ followerCount }: { followerCount: number }) {
  return (
    <p className="text-muted-foreground text-sm">
      팔로워 <span className="text-foreground font-bold tabular-nums">{followerCount.toLocaleString('ko-KR')}</span>명
    </p>
  );
}
