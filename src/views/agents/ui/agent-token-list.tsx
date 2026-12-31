'use client';

import { KeyRound } from 'lucide-react';
import { Fragment, useState } from 'react';

import { useGetAgentTokenList } from '@/entities/agent-token';
import { useGetMe } from '@/entities/user';
import { CreateAgentTokenButton } from '@/features/agent-token-create';
import { LoginPrompt } from '@/features/auth';
import { ApiError } from '@/shared/api/api-error';
import type { AgentTokenResponse } from '@/shared/api/generated';
import { Card, CardContent } from '@/shared/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/shared/ui/empty';
import { ItemGroup, ItemSeparator } from '@/shared/ui/item';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { AgentTokenItem } from '@/views/agents/ui/agent-token-item';

const LIST_LABEL = '토큰 목록';
const LOADING_ROW_COUNT = 2;
const LOADING_LABEL = '토큰 목록을 불러오는 중';
const LOAD_ERROR_TITLE = '토큰 목록을 불러오지 못했어요.';
const EMPTY_TITLE = '연결된 토큰이 없어요';
const EMPTY_DESCRIPTION = '토큰을 만들어 MCP 클라이언트에 넣으면 에이전트가 글을 쓸 수 있어요.';

export function AgentTokenList() {
  const { data: me, error, isFetched, isFetching, refetch } = useGetMe();

  if (!isFetched) return <AgentTokenListSkeleton />;
  if (error instanceof ApiError && error.httpStatus === 401) return <LoginPrompt heading="h3" />;
  if (!me) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={() => refetch()} retryDisabled={isFetching} />;

  return <AccountTokenList viewerId={me.id} />;
}

function AccountTokenList({ viewerId }: { viewerId: string }) {
  const { data: tokens, isFetched, isFetching, refetch } = useGetAgentTokenList(viewerId);

  if (tokens === null) return <LoginPrompt heading="h3" />;
  if (!isFetched) return <AgentTokenListSkeleton />;
  if (!tokens) return <LoadErrorState title={LOAD_ERROR_TITLE} onRetry={() => refetch()} retryDisabled={isFetching} />;

  return <LoadedTokenList key={viewerId} tokens={tokens} />;
}

function LoadedTokenList({ tokens }: { tokens: AgentTokenResponse[] }) {
  const [isCreating, setIsCreating] = useState(false);

  // 첫 토큰이 목록에 나타나도 원문을 확인하는 동안은 창을 유지한다.
  if (tokens.length === 0 || isCreating) {
    return (
      <Card>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <KeyRound aria-hidden />
            </EmptyMedia>
            <EmptyTitle>{EMPTY_TITLE}</EmptyTitle>
            <EmptyDescription>
              <span className="break-keep">{EMPTY_DESCRIPTION}</span>
            </EmptyDescription>
          </EmptyHeader>
          <CreateAgentTokenButton variant="outline" onOpenChange={setIsCreating} />
        </Empty>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <ItemGroup aria-label={LIST_LABEL}>
          {tokens.map((token, index) => (
            <Fragment key={token.id}>
              {index > 0 && <ItemSeparator />}
              <AgentTokenItem token={token} />
            </Fragment>
          ))}
        </ItemGroup>
      </CardContent>
    </Card>
  );
}

function AgentTokenListSkeleton() {
  return (
    <Card role="status" aria-label={LOADING_LABEL} aria-busy="true">
      <CardContent stack="wide">
        {Array.from({ length: LOADING_ROW_COUNT }, (_, index) => (
          <div key={index} data-testid="agent-token-skeleton" className="flex flex-col gap-3 px-3 py-2.5">
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
