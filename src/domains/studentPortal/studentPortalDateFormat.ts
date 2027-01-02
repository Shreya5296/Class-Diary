import { formatDate } from '../../lib/dateFormat';

const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function getTodayIstIso(now: Date = new Date()): string {
  try {
    return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function getWeekdayShort(isoDate: string): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0));
  return WEEKDAYS_SHORT[dt.getUTCDay()] || '';
}

export function formatWeekdayShortDate(isoDate: string): string {
  const base = formatDate(isoDate);
  if (!base || base === '—') return '—';
  const wd = getWeekdayShort(isoDate);
  return wd ? `${wd}, ${base}` : base;
}

export function formatNextClassDate(isoDate: string): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return formatDate(isoDate);
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const wd = getWeekdayShort(isoDate);
  const mon = MONTHS_SHORT[monthIdx] || '';
  return `${wd ? `${wd}, ` : ''}${day} ${mon} ${year}`;
}

export function formatMonthYearHeader(yyyyMm: string): string {
  const m = String(yyyyMm || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return yyyyMm || 'Other';
  const monthName = MONTHS_FULL[Number(m[2]) - 1] || m[2];
  return `${monthName} ${m[1]}`;
}
