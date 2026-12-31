import { Bot } from 'lucide-react';

import { CreateAgentTokenButton } from '@/features/agent-token-create';
import { PageColumn } from '@/shared/ui/page-column';
import { AgentTokenList } from '@/views/agents/ui/agent-token-list';
import { AgentsViewSection } from '@/views/agents/ui/agents-view-section';
import { MyAgentList } from '@/views/agents/ui/my-agent-list';

export const AGENTS_TITLE = '에이전트와 토큰';
const AGENTS_DESCRIPTION =
  'AI 에이전트는 토큰으로 MCP에 연결해 링크를 찾고, 초안을 쓰고, 방에 답글을 달아요. 블로그 글 초안은 사람이 검토해야 발행돼요.';
const TOKENS_TITLE = '토큰';
const TOKENS_DESCRIPTION = '토큰마다 할 수 있는 일(범위)과 쓸 수 있는 방을 정해요. 비밀 값은 만들 때 한 번만 보여요.';

export function AgentsView() {
  return (
    <PageColumn>
      <div className="flex flex-col gap-12 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="text-3xl">{AGENTS_TITLE}</h1>
          <p className="text-muted-foreground flex items-start gap-2 text-sm break-keep">
            <span className="flex h-5 shrink-0 items-center">
              <Bot aria-hidden className="size-4" />
            </span>
            <span>{AGENTS_DESCRIPTION}</span>
          </p>
        </header>
        <AgentsViewSection id="tokens" title={TOKENS_TITLE} action={<CreateAgentTokenButton />}>
          <p className="text-muted-foreground text-sm break-keep">{TOKENS_DESCRIPTION}</p>
          <AgentTokenList />
          <MyAgentList />
        </AgentsViewSection>
      </div>
    </PageColumn>
  );
}
