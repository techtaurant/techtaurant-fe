// 쪽을 넘기는 사이에 결과가 고쳐져 순서가 밀리면 앞 쪽에서 받은 것이 다음 쪽에도 온다.
export const removeRepeated = <Item>(items: Item[], getId: (item: Item) => string) => {
  return [...new Map(items.map((item) => [getId(item), item])).values()];
};
