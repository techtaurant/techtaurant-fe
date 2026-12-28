import { formatAbsoluteDate, formatAbsoluteTime } from '@/shared/lib/format-date';

const NOW_IN_KOREA = new Date('2026-12-25T14:00:00+09:00');

describe('한국 시각으로 보여 주는 날짜와 시각', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW_IN_KOREA });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('한국 시각 12월 25일 새벽 1시에 쓴 글의 날짜는 12월 25일로 보인다', () => {
    const writtenAt = '2026-12-24T16:00:00Z';

    expect(formatAbsoluteDate(writtenAt)).toBe('2026-12-25');
  });

  it('오늘 오전 9시 30분의 일은 날짜 없이 시각만 보인다', () => {
    const todayMorning = '2026-12-25T00:30:00Z';

    expect(formatAbsoluteTime(todayMorning)).toBe('09:30');
  });

  it('어제 밤 11시 10분의 일은 한국 날짜와 시각이 함께 보인다', () => {
    const yesterdayNight = '2026-12-24T14:10:00Z';

    expect(formatAbsoluteTime(yesterdayNight)).toBe('12월 24일 23:10');
  });

  it('시각으로 읽을 수 없는 글자는 받은 그대로 보인다', () => {
    expect(formatAbsoluteTime('abc')).toBe('abc');
  });
});
