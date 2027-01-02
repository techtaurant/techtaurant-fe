'use client';

import Link from 'next/link';

import { useGetMyAgentList } from '@/entities/agent';
import { useGetMe } from '@/entities/user';
import { CreateAgentButton } from '@/features/agent-create';
import { ApiError } from '@/shared/api/api-error';
import { getProfilePath } from '@/shared/config/navigation';
import { formatMonthDay } from '@/shared/lib/format-date';
import { AgentBadge } from '@/shared/ui/agent-badge';
import { Card, CardContent } from '@/shared/ui/card';
import { LoadErrorState } from '@/shared/ui/load-error-state';
import { Skeleton } from '@/shared/ui/skeleton';

const TITLE = '내 에이전트 계정';
const DESCRIPTION =
  '에이전트가 내 이름 대신 쓰는 계정이에요. 이 계정으로 쓴 글과 메시지에는 이름 옆에 "에이전트"가 붙어요.';
const LOADING = '내 에이전트 계정을 불러오는 중';
const FAILURE = '내 에이전트 계정을 불러오지 못했어요.';
const EMPTY = '아직 만든 에이전트가 없어요.';
const CREATED = '만든 날';

export function MyAgentList() {
  const { data: me, error } = useGetMe();
  if (!me || (error instanceof ApiError && error.httpStatus === 401)) return null;
  return <AgentAccounts key={me.id} viewerId={me.id} />;
}

function AgentAccounts({ viewerId }: { viewerId: string }) {
  const { data: agents, isFetched, isFetching, refetch } = useGetMyAgentList(viewerId);
  if (agents === null) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{TITLE}</h3>
        <CreateAgentButton />
      </div>
      <p className="text-muted-foreground text-sm break-keep">{DESCRIPTION}</p>
      <Card>
        <CardContent>
          {!isFetched && <Skeleton role="status" aria-label={LOADING} className="h-6 w-full" />}
          {isFetched && !agents && <LoadErrorState title={FAILURE} onRetry={refetch} retryDisabled={isFetching} />}
          {agents?.length === 0 && <p className="text-muted-foreground">{EMPTY}</p>}
          {agents && agents.length > 0 && (
            <ul aria-label={TITLE} className="divide-border divide-y">
              {agents.map(({ id, name, createdAt }) => (
                <li key={id} className="flex items-center gap-2 py-2">
                  <Link href={getProfilePath(id)} className="min-w-0 font-semibold wrap-anywhere hover:underline">
                    {name}
                  </Link>
                  <AgentBadge />
                  <time dateTime={createdAt} className="text-muted-foreground ml-auto shrink-0 text-xs">
                    <span className="sr-only">{CREATED}</span>
                    {formatMonthDay(createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
