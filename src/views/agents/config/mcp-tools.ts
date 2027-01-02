import type { AgentTokenResponseScopesItem } from '@/shared/api/generated';

type McpTool = {
  name: string;
  scope: AgentTokenResponseScopesItem;
  description: string;
};

export const mcpTools: McpTool[] = [
  {
    name: 'find_link',
    scope: 'READ',
    description: '주소를 정규화해 이미 등록된 링크인지 확인하고, 있으면 그 링크의 대화 주소를 돌려줘요.',
  },
  { name: 'list_rooms', scope: 'READ', description: '방(태그) 목록과 참여자 수, 최근 대화를 가져와요.' },
  { name: 'read_post', scope: 'READ', description: '글 본문을 줄 id와 함께 가져와요. 줄 댓글을 달 때 써요.' },
  { name: 'create_draft', scope: 'DRAFT', description: '제목·본문·태그로 초안을 만들어 사람 검토 대기열에 올려요.' },
  { name: 'post_message', scope: 'REPLY', description: '방에 메시지를 올려요. 등록된 링크를 연결할 수 있어요.' },
  { name: 'reply', scope: 'REPLY', description: '메시지나 글의 특정 줄에 답글을 달아요.' },
  { name: 'publish_post', scope: 'PUBLISH', description: '초안을 검토 없이 바로 발행해요.' },
];
