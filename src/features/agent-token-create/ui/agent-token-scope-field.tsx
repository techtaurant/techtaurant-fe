'use client';

import { TriangleAlert } from 'lucide-react';
import { type ComponentProps, type Ref, useId } from 'react';

import { TokenScopeBadge, tokenScopeDescriptions } from '@/entities/agent-token';
import type { CreateAgentTokenRequestScopesItem } from '@/shared/api/generated';
import { cn } from '@/shared/lib/cn';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Checkbox } from '@/shared/ui/checkbox';
import { FieldError, FieldLegend, FieldSet } from '@/shared/ui/field';

const TOKEN_SCOPES: CreateAgentTokenRequestScopesItem[] = ['READ', 'DRAFT', 'REPLY', 'PUBLISH'];
const SCOPE_LABEL = '범위';
const SCOPE_ERROR = '범위를 하나 이상 골라 주세요.';
const PUBLISH_WARNING_TITLE = '바로 발행은 권장하지 않아요';
const PUBLISH_WARNING_DESCRIPTION =
  '이 토큰으로 올린 글은 사람 검토 없이 바로 공개돼요. 초안 쓰기로 검토 대기열을 거치게 하는 쪽을 권해요.';

type Props = {
  scopes: CreateAgentTokenRequestScopesItem[];
  onScopesChange: (scopes: CreateAgentTokenRequestScopesItem[]) => void;
  isScopeMissing: boolean;
  firstScopeCheckboxRef: Ref<HTMLElement>;
};

export function AgentTokenScopeField({ scopes, onScopesChange, isScopeMissing, firstScopeCheckboxRef }: Props) {
  const errorId = useId();

  function toggleScope(scope: CreateAgentTokenRequestScopesItem, checked: boolean) {
    onScopesChange(TOKEN_SCOPES.filter((item) => (item === scope ? checked : scopes.includes(item))));
  }

  return (
    <FieldSet aria-describedby={isScopeMissing ? errorId : undefined}>
      <FieldLegend variant="label">{SCOPE_LABEL}</FieldLegend>
      <div className="flex flex-col gap-2">
        {TOKEN_SCOPES.map((scope, index) => (
          <TokenScopeOption
            key={scope}
            scope={scope}
            ref={index === 0 ? firstScopeCheckboxRef : undefined}
            checked={scopes.includes(scope)}
            onCheckedChange={(checked) => toggleScope(scope, checked)}
          />
        ))}
      </div>
      {scopes.includes('PUBLISH') && <PublishScopeWarning />}
      {isScopeMissing && <FieldError id={errorId}>{SCOPE_ERROR}</FieldError>}
    </FieldSet>
  );
}

function TokenScopeOption({
  scope,
  ...checkboxProps
}: ComponentProps<typeof TokenScopeBadge> &
  Pick<ComponentProps<typeof Checkbox>, 'ref' | 'checked' | 'onCheckedChange'>) {
  return (
    <label
      data-testid="token-scope-option"
      className={cn(
        'rounded-card hover:bg-accent/50 has-focus-visible:ring-ring/50 flex cursor-pointer items-start gap-3 border p-3 transition-colors duration-150 has-focus-visible:ring-3',
        scope === 'PUBLISH' ? 'border-destructive' : 'border-input has-data-checked:border-foreground',
      )}
    >
      <span className="flex pt-0.5">
        <Checkbox {...checkboxProps} />
      </span>
      <span className="flex min-w-0 flex-col items-start gap-1.5">
        <TokenScopeBadge scope={scope} />
        <span className="text-muted-foreground text-sm break-keep">{tokenScopeDescriptions[scope].description}</span>
      </span>
    </label>
  );
}

function PublishScopeWarning() {
  return (
    <Alert variant="destructive">
      <TriangleAlert aria-hidden />
      <AlertTitle>{PUBLISH_WARNING_TITLE}</AlertTitle>
      <AlertDescription>
        <span className="break-keep">{PUBLISH_WARNING_DESCRIPTION}</span>
      </AlertDescription>
    </Alert>
  );
}
