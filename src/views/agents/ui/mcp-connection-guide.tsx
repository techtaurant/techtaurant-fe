'use client';

import { Copy } from 'lucide-react';

import { API_BASE_URL } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { toast } from '@/shared/ui/toast';

const ENDPOINT_LABEL = '엔드포인트';
const CONFIG_TITLE = '클라이언트 설정';
const COPY_LABEL = '클라이언트 설정 JSON 복사';
const COPY_TEXT = '복사';
const COPY_SUCCESS = '설정 JSON을 복사했어요';
const COPY_FAILURE = '설정 JSON을 복사하지 못했어요. 코드 블록을 길게 눌러 직접 복사해 주세요';
const MCP_ENDPOINT = `${API_BASE_URL}/mcp`;

// .mcp.json이 저장소에 올라가도 토큰 원문이 노출되지 않도록 환경 변수 이름만 넣는다.
const MCP_CLIENT_CONFIG_JSON = JSON.stringify(
  {
    mcpServers: {
      buzzet: {
        type: 'http',
        url: MCP_ENDPOINT,
        headers: { Authorization: 'Bearer ${BUZZET_TOKEN}' },
      },
    },
  },
  null,
  2,
);

async function copyClientConfig() {
  try {
    await navigator.clipboard.writeText(MCP_CLIENT_CONFIG_JSON);
  } catch {
    toast.error(COPY_FAILURE);
    return;
  }
  toast.success(COPY_SUCCESS);
}

export function McpConnectionGuide() {
  return (
    <Card>
      <CardContent stack="relaxed">
        <dl className="flex flex-col gap-2">
          <dt className="text-muted-foreground text-xs">{ENDPOINT_LABEL}</dt>
          <dd>
            <code data-testid="mcp-endpoint" className="font-mono text-sm break-all">
              {MCP_ENDPOINT}
            </code>
          </dd>
        </dl>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <p id="mcp-client-config-title" className="text-sm font-semibold">
              {CONFIG_TITLE} <span className="text-muted-foreground font-mono text-xs">.mcp.json</span>
            </p>
            <Button variant="outline" aria-label={COPY_LABEL} onClick={copyClientConfig}>
              <Copy aria-hidden />
              {COPY_TEXT}
            </Button>
          </div>
          <pre
            data-testid="mcp-client-config"
            tabIndex={0}
            aria-labelledby="mcp-client-config-title"
            className="rounded-card bg-muted overflow-x-auto p-4 font-mono text-xs/relaxed"
          >
            <code>{MCP_CLIENT_CONFIG_JSON}</code>
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}
