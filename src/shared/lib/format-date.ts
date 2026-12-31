const MILLISECONDS_PER_MINUTE = 60_000;
const MILLISECONDS_PER_HOUR = 60 * MILLISECONDS_PER_MINUTE;
const MILLISECONDS_PER_DAY = 24 * MILLISECONDS_PER_HOUR;
const RELATIVE_DAY_THRESHOLD_MS = 7 * MILLISECONDS_PER_DAY;
const RELATIVE_CALENDAR_DAY_LIMIT = 7;

const KOREA_DATE_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const formatDisplayTime = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  const diffMs = Math.max(0, Date.now() - date.getTime());

  if (diffMs < MILLISECONDS_PER_MINUTE) return '방금 전';
  if (diffMs < MILLISECONDS_PER_HOUR) return `${Math.floor(diffMs / MILLISECONDS_PER_MINUTE)}분 전`;
  if (diffMs < MILLISECONDS_PER_DAY) return `${Math.floor(diffMs / MILLISECONDS_PER_HOUR)}시간 전`;
  if (diffMs < 2 * MILLISECONDS_PER_DAY) return '어제';

  if (diffMs < RELATIVE_DAY_THRESHOLD_MS) {
    return `${Math.floor(diffMs / MILLISECONDS_PER_DAY)}일 전`;
  }

  return formatDateToYmd(date);
};

export const formatMonthDay = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  const { year, month, day } = getKoreaDateTime(date);
  const monthDay = `${Number(month)}월 ${Number(day)}일`;

  return year === getKoreaDateTime(new Date()).year ? monthDay : `${year}년 ${monthDay}`;
};

export const formatPublishedTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const { hour, minute } = getKoreaDateTime(date);
  return `${formatMonthDay(value)} ${hour}:${minute}`;
};

export const formatAbsoluteDate = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return formatDateToYmd(date);
};

export const formatAbsoluteTime = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  const { month, day, hour, minute } = getKoreaDateTime(date);
  const time = `${hour}:${minute}`;
  const isToday = formatDateToYmd(date) === formatDateToYmd(new Date());

  return isToday ? time : `${Number(month)}월 ${Number(day)}일 ${time}`;
};

export const countCalendarDaysAgo = (value: string) => {
  const today = Date.parse(formatDateToYmd(new Date()));
  const writtenDay = Date.parse(formatDateToYmd(new Date(value)));

  return Math.max(0, (today - writtenDay) / MILLISECONDS_PER_DAY);
};

export const formatMessageTime = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  const daysAgo = countCalendarDaysAgo(value);

  if (daysAgo === 0) {
    const { hour, minute } = getKoreaDateTime(date);

    return `${hour}:${minute}`;
  }

  if (daysAgo === 1) return '어제';
  if (daysAgo <= RELATIVE_CALENDAR_DAY_LIMIT) return `${daysAgo}일 전`;

  return formatDateToYmd(date);
};

const getKoreaDateTime = (date: Date) => {
  const parts = KOREA_DATE_TIME_FORMAT.formatToParts(date);
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return { year, month, day, hour, minute };
};

const formatDateToYmd = (date: Date) => {
  const { year, month, day } = getKoreaDateTime(date);

  return `${year}-${month}-${day}`;
};

export const formatConversationDate = (value: string) => {
  const days = countCalendarDaysAgo(value);
  if (days === 0) return '오늘';
  if (days === 1) return '어제';
  return days <= RELATIVE_CALENDAR_DAY_LIMIT ? `${days}일 전` : formatAbsoluteDate(value);
};
