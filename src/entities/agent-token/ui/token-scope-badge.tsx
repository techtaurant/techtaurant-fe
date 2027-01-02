import { tokenScopeDescriptions } from '@/entities/agent-token/config/token-scopes';
import type { AgentTokenResponseScopesItem } from '@/shared/api/generated';
import type { HueNumber } from '@/shared/lib/hue';
import { Badge } from '@/shared/ui/badge';

const SCOPE_BADGE_HUES: Record<Exclude<AgentTokenResponseScopesItem, 'PUBLISH'>, HueNumber> = {
  READ: 2,
  DRAFT: 5,
  REPLY: 1,
};

export function TokenScopeBadge({ scope }: { scope: AgentTokenResponseScopesItem }) {
  const { label } = tokenScopeDescriptions[scope];

  if (scope === 'PUBLISH') return <Badge variant="destructive">{label}</Badge>;

  return (
    <Badge variant="outline" hue={SCOPE_BADGE_HUES[scope]}>
      {label}
    </Badge>
  );
}
