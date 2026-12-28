const classHelpers = new Set(['cn', 'clsx', 'cx', 'cva', 'tv', 'twMerge', 'twJoin', 'classNames']);

function isClassPosition(node) {
  return (
    (node.type === 'JSXAttribute' && node.name.name === 'className') ||
    (node.type === 'Property' && (node.key.name ?? node.key.value) === 'className') ||
    (node.type === 'CallExpression' && classHelpers.has(node.callee.name))
  );
}

// 다른 파일에서 쓰는 상수는 쓰이는 자리를 볼 수 없으므로 *_CLASS(ES)·*ClassName(s) 이름으로 알아본다.
function hasClassConstantName(declarator) {
  return /(?:_CLASS(?:ES)?|ClassNames?)$/.test(declarator.id.name ?? '');
}

function isUsedAsClass(declarator, sourceCode) {
  return sourceCode
    .getDeclaredVariables(declarator)
    .flatMap(({ references }) => references)
    .some(({ identifier }) => sourceCode.getAncestors(identifier).some(isClassPosition));
}

// 문자열이 className이나 클래스 병합 함수에 바로 적혔거나, 그 자리에 쓰이는 상수에 담겼는지 본다.
export function isClassSource(node, sourceCode) {
  return sourceCode
    .getAncestors(node)
    .some(
      (ancestor) =>
        isClassPosition(ancestor) ||
        (ancestor.type === 'VariableDeclarator' &&
          (hasClassConstantName(ancestor) || isUsedAsClass(ancestor, sourceCode))),
    );
}
