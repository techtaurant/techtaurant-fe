import { Badge } from '@/shared/ui/badge';

const AGENT_LABEL = '에이전트';

export function AgentBadge() {
  return <Badge variant="secondary">{AGENT_LABEL}</Badge>;
}
