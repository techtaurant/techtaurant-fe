import { extractAttachmentIds } from '@/entities/post-write/lib/extract-attachment-ids';
import { renderPostMarkdown } from '@/shared/lib/markdown/render-post-markdown';

const ID = '550e8400-e29b-41d4-a716-446655440000';
const OTHER_ID = '6fa459ea-ee8a-4ca4-894e-db77e160355e';
const IMAGE = `![그림](${ID})`;

const DRAWN_IMAGES: [name: string, content: string][] = [
  ['문단', `앞 글 ${IMAGE} 뒤 글`],
  ['제목이 있는 문법', `![그림](${ID} "설명")`],
  ['꺾쇠로 감싼 주소', `![그림](<${ID}>)`],
  ['참조 문법', `![그림][ref]\n\n[ref]: ${ID}`],
  ['링크로 감싼 이미지', `[${IMAGE}](https://example.com)`],
  ['인용', `> ${IMAGE}`],
  ['목록', `- 항목\n  - ${IMAGE}`],
  ['표', `| 그림 |\n| --- |\n| ${IMAGE} |`],
  ['제목 줄', `## ${IMAGE}`],
  ['접기 안의 문단', `<details>\n\n${IMAGE}\n\n</details>`],
  ['대괄호가 든 파일 이름', `![화면[1].png](${ID})`],
];

const PLAIN_TEXTS: [name: string, content: string][] = [
  ['문장', `요청 ${ID}가 실패했어요.`],
  ['주소', `https://example.com/orders/${ID}`],
  ['링크의 주소', `[주문](${ID})`],
  ['다른 곳에 있는 이미지의 주소', `![그림](https://example.com/${ID}.png)`],
  ['코드 블록의 로그', `\`\`\`\nINFO request=${ID}\n\`\`\``],
  ['코드 블록의 이미지 문법', `\`\`\`md\n${IMAGE}\n\`\`\``],
  ['들여쓴 코드의 이미지 문법', `예시\n\n    ${IMAGE}`],
  ['인라인 코드의 이미지 문법', `\`${IMAGE}\``],
  ['수식의 이미지 문법', `$${IMAGE}$`],
  ['HTML 주석의 이미지 문법', `<!-- ${IMAGE} -->`],
  ['HTML img 태그', `<img src="${ID}">`],
];

// 화면이 첨부의 주소로 바꿔 그린 이미지의 id를 읽는다.
const readDrawnAttachmentIds = (content: string) => {
  const container = document.createElement('div');
  container.innerHTML = renderPostMarkdown(
    content,
    [ID, OTHER_ID].map((attachmentId) => ({
      attachmentId,
      presignedUrl: `https://images.example.com/?id=${attachmentId}`,
    })),
  ).html;

  return Array.from(
    container.querySelectorAll<HTMLImageElement>('img[src^="https://images.example.com/"]'),
    ({ src }) => new URL(src).searchParams.get('id'),
  );
};

describe('본문에서 첨부 id 찾기', () => {
  it.each(DRAWN_IMAGES)('이미지로 그려지는 첨부의 id를 찾는다: %s', (_, content) => {
    expect(readDrawnAttachmentIds(content)).toEqual([ID]);
    expect(extractAttachmentIds(content)).toEqual([ID]);
  });

  it.each(PLAIN_TEXTS)('이미지로 그려지지 않는 UUID는 넣지 않는다: %s', (_, content) => {
    expect(readDrawnAttachmentIds(content)).toEqual([]);
    expect(extractAttachmentIds(content)).toEqual([]);
  });

  it('이미지의 설명 안에 적은 이미지는 넣지 않는다', () => {
    const content = `![설명 ${IMAGE}](${OTHER_ID})`;

    expect(readDrawnAttachmentIds(content)).toEqual([OTHER_ID]);
    expect(extractAttachmentIds(content)).toEqual([OTHER_ID]);
  });

  it('글자로 적은 UUID가 섞여 있어도 이미지의 id만 나온 순서대로 찾는다', () => {
    const content = `요청 ${crypto.randomUUID()}\n\n![둘째](${OTHER_ID})\n\n${IMAGE}`;

    expect(extractAttachmentIds(content)).toEqual([OTHER_ID, ID]);
  });

  it('같은 이미지를 두 번 넣어도 id는 하나다', () => {
    expect(extractAttachmentIds(`${IMAGE}\n\n${IMAGE}`)).toEqual([ID]);
  });

  it('대문자로 적은 id도 적은 그대로 찾는다', () => {
    expect(extractAttachmentIds(`![그림](${ID.toUpperCase()})`)).toEqual([ID.toUpperCase()]);
  });

  it('이미지가 없으면 빈 목록이다', () => {
    expect(extractAttachmentIds('글만 있어요.')).toEqual([]);
  });
});
