import { randomUUID } from 'node:crypto';

// DB를 비우지 않고 여러 번, 여러 테스트를 함께 돌려도 겹치지 않는 이름을 만든다. 예: "김디비" → "김디비-3f9a1c07"
export function createUniqueName(label: string): string {
  return `${label}-${randomUUID().slice(0, 8)}`;
}
