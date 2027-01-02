const ROOT_FONT_SIZE = 16;

const getWidthCondition = (query: string, feature: 'min-width' | 'max-width') => {
  const condition = new RegExp(`${feature}:\\s*([\\d.]+)(px|rem)`).exec(query);
  if (!condition) return null;

  const [, value, unit] = condition;
  return unit === 'rem' ? Number(value) * ROOT_FONT_SIZE : Number(value);
};

// jsdom에는 matchMedia가 없다. 화면 폭을 width로 두고 px나 rem으로 쓴 min-width, max-width 질의만 계산한다.
export function stubViewportWidth(width: number): void {
  const matchMedia = (query: string): MediaQueryList => {
    const minWidth = getWidthCondition(query, 'min-width');
    const maxWidth = getWidthCondition(query, 'max-width');
    const hasWidthCondition = minWidth !== null || maxWidth !== null;

    return {
      matches: hasWidthCondition && width >= (minWidth ?? 0) && width <= (maxWidth ?? Infinity),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    };
  };

  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: matchMedia });
}
