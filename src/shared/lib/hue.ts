export type HueNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const HUE_COUNT = 8;

// Tailwind는 코드에 적힌 클래스 이름만 만들므로 색 번호별 클래스를 문자열 그대로 적는다.
const HUE_BACKGROUND_CLASSES: Record<HueNumber, string> = {
  1: 'bg-hue-1',
  2: 'bg-hue-2',
  3: 'bg-hue-3',
  4: 'bg-hue-4',
  5: 'bg-hue-5',
  6: 'bg-hue-6',
  7: 'bg-hue-7',
  8: 'bg-hue-8',
};

const HUE_GRADIENT_START_CLASSES: Record<HueNumber, string> = {
  1: 'from-hue-1',
  2: 'from-hue-2',
  3: 'from-hue-3',
  4: 'from-hue-4',
  5: 'from-hue-5',
  6: 'from-hue-6',
  7: 'from-hue-7',
  8: 'from-hue-8',
};

export function getHueNumber(seed: string): HueNumber {
  const charCodeSum = [...seed].reduce((total, character) => total + character.charCodeAt(0), 0);

  return ((charCodeSum % HUE_COUNT) + 1) as HueNumber;
}

export function getHueBackgroundClass(hue: HueNumber): string {
  return HUE_BACKGROUND_CLASSES[hue];
}

export function getHueGradientStartClass(hue: HueNumber): string {
  return HUE_GRADIENT_START_CLASSES[hue];
}
