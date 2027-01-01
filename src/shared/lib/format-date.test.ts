import {
  formatAbsoluteDate,
  formatAbsoluteTime,
  formatConversationDate,
  formatMessageTime,
  formatMonthDay,
} from '@/shared/lib/format-date';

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

  it.each([
    ['2026-11-19T15:00:00Z', '11월 20일'],
    ['2027-05-19T15:00:00Z', '2027년 5월 20일'],
  ])('한국 시각으로 올해에만 연도를 생략해 %s를 "%s"로 보인다', (value, expected) => {
    expect(formatMonthDay(value)).toBe(expected);
  });

  it.each([
    ['2026-12-13T00:02:00Z', '12월 13일 09:02'],
    ['2025-12-13T00:02:00Z', '2025년 12월 13일 09:02'],
    ['2025-12-31T15:02:00Z', '1월 1일 00:02'],
  ])('발행 시각 %s는 한국 시각으로 올해만 연도를 빼고 "%s"로 보인다', async (value, expected) => {
    const dates = await import('@/shared/lib/format-date');
    if (!('formatPublishedTime' in dates) || typeof dates.formatPublishedTime !== 'function') {
      throw new Error('발행 시각을 표시할 formatPublishedTime 함수가 없습니다.');
    }

    expect(dates.formatPublishedTime(value)).toBe(expected);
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

  it('대화 구분선은 한국 자정을 기준으로 일주일까지 상대 날짜를 보인다', () => {
    expect(formatConversationDate('2026-12-24T15:01:00Z')).toBe('오늘');
    expect(formatConversationDate('2026-12-24T14:59:00Z')).toBe('어제');
    expect(formatConversationDate('2026-12-17T15:01:00Z')).toBe('7일 전');
    expect(formatConversationDate('2026-12-17T14:59:00Z')).toBe('2026-12-17');
  });

  it('메시지의 시각은 24시간 차이가 아니라 한국 달력으로 센 날에 따라 보인다', () => {
    const todayFirstMinutes = '2026-12-24T15:01:00Z';
    const yesterdayLastMinute = '2026-12-24T14:59:00Z';
    const sevenDaysAgoFirstMinutes = '2026-12-17T15:01:00Z';
    const eightDaysAgoLastMinute = '2026-12-17T14:59:00Z';

    expect(formatMessageTime(todayFirstMinutes)).toBe('00:01');
    expect(formatMessageTime(yesterdayLastMinute)).toBe('어제');
    expect(formatMessageTime(sevenDaysAgoFirstMinutes)).toBe('7일 전');
    expect(formatMessageTime(eightDaysAgoLastMinute)).toBe('2026-12-17');
  });

  it('기기의 시계가 자정 앞에서 늦어 내일 쓴 것으로 보이는 메시지는 오늘 쓴 것처럼 시각만 보인다', () => {
    jest.setSystemTime(new Date('2026-12-25T23:59:00+09:00'));
    const tomorrowFirstMinutes = '2026-12-25T15:01:00Z';

    expect(formatMessageTime(tomorrowFirstMinutes)).toBe('00:01');
  });

  it('메시지의 시각으로 읽을 수 없는 글자는 받은 그대로 보인다', () => {
    expect(formatMessageTime('abc')).toBe('abc');
  });
});
