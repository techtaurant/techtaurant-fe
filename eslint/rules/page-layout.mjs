import { isClassSource } from './class-source.mjs';

// 페이지 틀을 정하는 유틸리티와 쓸 수 있는 값이다. 값은 globals.css의 페이지 틀 토큰이다.
const PAGE_TOP = 'page-top';
const PAGE_GUTTER = 'page-gutter';
const NO_TOKEN = [];
const allowedValuesByUtility = new Map([
  ['p', NO_TOKEN],
  ['py', NO_TOKEN],
  ['pt', [PAGE_TOP]],
  ['pbs', [PAGE_TOP]],
  ...['px', 'pl', 'pr', 'ps', 'pe'].map((utility) => [utility, [PAGE_GUTTER]]),
  ...['m', 'my', 'mt', 'mbs'].map((utility) => [utility, ['auto', '0']]),
  ...['mx', 'ml', 'mr', 'ms', 'me'].map((utility) => [utility, ['auto', '0', PAGE_GUTTER]]),
  ['max-w', ['page-column', 'full', 'none']],
]);
const utilityNames = [...allowedValuesByUtility.keys()].sort((first, second) => second.length - first.length).join('|');
// 반응형·상태 변형과 important, 음수를 걷어 내고 유틸리티와 값을 나눈다. 괄호 안의 콜론은 변형 구분자가 아니다.
const pageFrameUtility = new RegExp(`(?:^|:)!?(-?)(${utilityNames})-([^:\\s]+|\\(.+\\)|\\[.+\\])$`);

function isOffPageFrame(token) {
  const utility = token.replace(/!$/, '').match(pageFrameUtility);
  if (!utility) return false;
  const [, negativeSign, utilityName, value] = utility;
  return negativeSign === '-' || !allowedValuesByUtility.get(utilityName).includes(value);
}

export const pageLayout = {
  meta: {
    type: 'problem',
    schema: [
      {
        type: 'object',
        properties: { allow: { type: 'array', items: { type: 'string' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      offFrame:
        '"{{token}}"은 페이지 틀의 값이 아닙니다. 최대 너비는 max-w-page-column, 좌우 여백은 px-page-gutter, 위 시작 위치는 pt-page-top으로 정하고, 요소 사이 간격은 margin 대신 부모의 gap으로 정하세요.',
    },
  },
  create(context) {
    // 틀이 아닌 안쪽 요소가 쓰는 값은 파일마다 allow에 적는다.
    const allowedTokens = new Set(context.options[0]?.allow ?? []);

    function check(node, text) {
      if (typeof text !== 'string' || !isClassSource(node, context.sourceCode)) return;
      for (const token of text.split(/\s+/)) {
        if (!allowedTokens.has(token) && isOffPageFrame(token)) {
          context.report({ node, messageId: 'offFrame', data: { token } });
        }
      }
    }

    return {
      Literal(node) {
        check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.cooked);
      },
    };
  },
};
