import { readFileSync } from 'node:fs';

import { isClassSource } from './class-source.mjs';

const theme = readFileSync(new URL('../../src/app/globals.css', import.meta.url), 'utf8');
const fontSizeTokens = new Set(
  Array.from(theme.matchAll(/^\s*--(text-[a-z0-9]+(?:-[a-z0-9]+)*):/gm), ([, token]) => token),
);
const scaleUtility = /(?:^|:)!?(text-(?:xs|sm|base|lg|\d*xl))(?:\/[^\s]+)?!?$/;
const sizeVariableUtility = /(?:^|:)!?text-\(length:--([^)]+)\)(?:\/[^\s]+)?!?$/;

export const typeScale = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      offScale:
        '"{{token}}"은 디자인 시스템의 글자 크기가 아닙니다. src/app/globals.css에 있는 글자 크기를 쓰세요: {{fontSizes}}',
    },
  },
  create(context) {
    function check(node, text) {
      if (typeof text !== 'string' || !text.includes('text-')) return;
      if (!isClassSource(node, context.sourceCode)) return;

      for (const token of text.split(/\s+/)) {
        const scaleToken = token.match(scaleUtility)?.[1] ?? token.match(sizeVariableUtility)?.[1];
        if (scaleToken && !fontSizeTokens.has(scaleToken)) {
          context.report({ node, messageId: 'offScale', data: { token, fontSizes: [...fontSizeTokens].join(', ') } });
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
