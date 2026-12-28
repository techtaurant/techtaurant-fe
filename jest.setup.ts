import '@testing-library/jest-dom';

// cmdk가 부르지만 jsdom에는 없는 기능이다. jsdom은 크기를 재거나 스크롤하지 않으므로 빈 함수로 둔다.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
// node 환경으로 도는 테스트에는 Element가 없다.
if (typeof Element !== 'undefined') {
  Element.prototype.scrollIntoView ??= () => {};
}
