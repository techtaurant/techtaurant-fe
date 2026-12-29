type EnterListener = (element: Element) => void;

// jsdom에는 IntersectionObserver가 없다. 지켜보는 요소가 화면에 들어온 것을 테스트가 enterViewport로 직접 알린다.
export function stubIntersectionObserver() {
  const enterListeners = new Map<Element, EnterListener>();

  class FakeIntersectionObserver {
    constructor(private readonly callback: IntersectionObserverCallback) {}

    observe(element: Element) {
      enterListeners.set(element, (target) => {
        const entry = { isIntersecting: true, target } as IntersectionObserverEntry;
        this.callback([entry], this as unknown as IntersectionObserver);
      });
    }

    unobserve(element: Element) {
      enterListeners.delete(element);
    }

    disconnect() {
      enterListeners.clear();
    }
  }

  Object.defineProperty(window, 'IntersectionObserver', {
    configurable: true,
    writable: true,
    value: FakeIntersectionObserver,
  });

  return {
    enterViewport: () => enterListeners.forEach((notifyEnter, element) => notifyEnter(element)),
  };
}
