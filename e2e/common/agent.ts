import type { BrowserContext } from '@playwright/test';

import { requestApi } from './api';

type NewAgentToken = {
  name: string;
  accountUserId: string;
  scopes: ('READ' | 'DRAFT' | 'REPLY' | 'PUBLISH')[];
  expiryDays: 30 | 90 | 365;
  roomIds?: string[];
};

export async function createAgent(context: BrowserContext, name: string): Promise<string> {
  const { id } = await requestApi<Record<string, unknown>>(context, 'POST', '/api/agents', { name });
  if (typeof id !== 'string') throw new Error('생성한 에이전트의 ID가 없습니다.');
  return id;
}

export async function createAgentToken(context: BrowserContext, input: NewAgentToken) {
  const { id, token } = await requestApi<Record<string, unknown>>(context, 'POST', '/api/agent-tokens', {
    ...input,
    roomIds: input.roomIds ?? [],
  });
  if (typeof id !== 'string' || typeof token !== 'string') throw new Error('생성한 토큰의 ID 또는 원문이 없습니다.');
  return { id, token };
}
