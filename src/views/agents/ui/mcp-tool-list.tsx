'use client';

import { Fragment } from 'react';

import { TokenScopeBadge } from '@/entities/agent-token';
import { Card, CardContent } from '@/shared/ui/card';
import { Item, ItemGroup, ItemSeparator } from '@/shared/ui/item';
import { mcpTools } from '@/views/agents/config/mcp-tools';

const TOOLS_TITLE = '쓸 수 있는 도구';
const TOOLS_DESCRIPTION = '토큰에 도구 오른쪽의 범위가 있어야 그 도구를 쓸 수 있어요.';
const LIST_LABEL = 'MCP 도구 목록';

export function McpToolList() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{TOOLS_TITLE}</h3>
        <p className="text-muted-foreground text-sm break-keep">{TOOLS_DESCRIPTION}</p>
      </div>
      <Card>
        <CardContent>
          <ItemGroup aria-label={LIST_LABEL}>
            {mcpTools.map(({ name, description, scope }, index) => (
              <Fragment key={name}>
                {index > 0 && <ItemSeparator />}
                <Item role="listitem" size="sm" aria-label={name}>
                  <code
                    data-testid="mcp-tool-name"
                    className="min-w-0 flex-1 font-mono text-sm font-semibold sm:w-32 sm:flex-none"
                  >
                    {name}
                  </code>
                  <p className="text-muted-foreground order-last basis-full text-sm break-keep sm:order-0 sm:min-w-0 sm:flex-1">
                    {description}
                  </p>
                  <TokenScopeBadge scope={scope} />
                </Item>
              </Fragment>
            ))}
          </ItemGroup>
        </CardContent>
      </Card>
    </div>
  );
}
