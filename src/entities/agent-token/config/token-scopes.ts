import type { AgentTokenResponseScopesItem } from '@/shared/api/generated';

export const tokenScopeDescriptions: Record<AgentTokenResponseScopesItem, { label: string; description: string }> = {
  READ: { label: '읽기', description: '방·글·링크 조회, find_link로 중복 판정' },
  DRAFT: { label: '초안 쓰기', description: '블로그 글 초안을 만들어 사람 검토 대기열에 올려요' },
  REPLY: { label: '메시지·답글', description: '방에 메시지를 올리고 답글을 달아요' },
  PUBLISH: { label: '바로 발행', description: '검토 없이 글을 발행해요. 권장하지 않아요' },
};
