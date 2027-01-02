import Link from 'next/link';
import type { ReactNode } from 'react';

import { TokenScopeBadge } from '@/entities/agent-token';
import { RevokeAgentTokenButton } from '@/features/agent-token-revoke';
import type { AgentTokenResponse } from '@/shared/api/generated';
import { getProfilePath, getRoomPath } from '@/shared/config/navigation';
import { formatDisplayTime, formatMonthDay } from '@/shared/lib/format-date';
import { AgentBadge } from '@/shared/ui/agent-badge';
import { Badge } from '@/shared/ui/badge';
import { Item, ItemActions, ItemContent, ItemTitle } from '@/shared/ui/item';

const HIDDEN_SECRET_MARK = '••••••••';
const HIDDEN_SECRET_LABEL = '뒷자리는 가려 둠';
const ACCOUNT_LABEL = '계정';
const MY_ACCOUNT_DESCRIPTION = '내 계정으로 쓰는 에이전트';
const SCOPES_LABEL = '범위';
const ROOMS_LABEL = '쓸 수 있는 방';
const ALL_ROOMS = '모든 방';
const NO_ROOMS = '쓸 수 있는 방 없음';
const CREATED_LABEL = '만든 날';
const LAST_USED_LABEL = '마지막 사용';
const NEVER_USED = '아직 없음';
const EXPIRES_LABEL = '만료';
const EXPIRED_LABEL = '만료됨';

export function AgentTokenItem({ token }: { token: AgentTokenResponse }) {
  const { account, createdAt, lastUsedAt, expiresAt } = token;

  return (
    <Item role="listitem" aria-label={token.name}>
      <ItemContent className="min-w-0">
        <ItemTitle className="max-w-full">{token.name}</ItemTitle>
        <p data-testid="agent-token-prefix" className="text-muted-foreground font-mono text-xs">
          {token.tokenPrefix}
          <span aria-hidden="true">{HIDDEN_SECRET_MARK}</span>
          <span className="sr-only"> {HIDDEN_SECRET_LABEL}</span>
        </p>
      </ItemContent>
      <ItemActions>
        <RevokeAgentTokenButton token={token} />
      </ItemActions>
      <div className="flex min-w-0 basis-full flex-col gap-3">
        <dl className="flex flex-col gap-2">
          <TokenDetailRow term={ACCOUNT_LABEL}>
            <Link href={getProfilePath(account.id)} className="font-semibold hover:underline">
              {account.name}
            </Link>
            {account.isAgent ? <AgentBadge /> : <span className="text-muted-foreground">{MY_ACCOUNT_DESCRIPTION}</span>}
          </TokenDetailRow>
          <TokenDetailRow term={SCOPES_LABEL}>
            {token.scopes.map((scope) => (
              <TokenScopeBadge key={scope} scope={scope} />
            ))}
          </TokenDetailRow>
          <TokenDetailRow term={ROOMS_LABEL}>
            <TokenRooms token={token} />
          </TokenDetailRow>
        </dl>
        <dl data-testid="agent-token-dates" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <TokenDate term={CREATED_LABEL} dateTime={createdAt} />
          <TokenDate term={LAST_USED_LABEL} dateTime={lastUsedAt} relative />
          <TokenDate term={EXPIRES_LABEL} dateTime={expiresAt}>
            {new Date(expiresAt) <= new Date() && <Badge variant="outline">{EXPIRED_LABEL}</Badge>}
          </TokenDate>
        </dl>
      </div>
    </Item>
  );
}

function TokenDetailRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <dt className="text-muted-foreground w-24 shrink-0 pt-0.5 text-xs">{term}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-1.5 wrap-anywhere">{children}</dd>
    </div>
  );
}

function TokenRooms({ token }: { token: AgentTokenResponse }) {
  if (!token.isRoomRestricted) return ALL_ROOMS;
  if (token.rooms.length === 0) return NO_ROOMS;

  return token.rooms.map(({ id, name }) => (
    <Link key={id} href={getRoomPath(id)} className="hover:underline">
      #{name}
    </Link>
  ));
}

type TokenDateProps = { term: string; dateTime?: string; relative?: boolean; children?: ReactNode };

function TokenDate({ term, dateTime, relative, children }: TokenDateProps) {
  const format = relative ? formatDisplayTime : formatMonthDay;

  return (
    <div className="flex items-center gap-1.5">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="flex flex-wrap items-center gap-1.5 font-mono">
        {dateTime ? (
          <time dateTime={dateTime} suppressHydrationWarning>
            {format(dateTime)}
          </time>
        ) : (
          NEVER_USED
        )}
        {children}
      </dd>
    </div>
  );
}
