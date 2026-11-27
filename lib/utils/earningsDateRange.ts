import {
  addCalendarDays,
  getShopTodayYMD,
  SHOP_BUSINESS_TIMEZONE,
} from '@/lib/utils/shopHours';

export type EarningsPreset = 'this_month' | 'last_7' | 'last_14' | 'custom';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 366;

export function isValidEarningsDateParam(d: string): boolean {
  return DATE_RE.test(d);
}

export function getMonthStartYMD(todayYmd: string): string {
  const [y, m] = todayYmd.split('-');
  return `${y}-${m}-01`;
}

export function getPresetEarningsRange(
  preset: Exclude<EarningsPreset, 'custom'>,
  todayYmd = getShopTodayYMD(SHOP_BUSINESS_TIMEZONE)
): { from: string; to: string } {
  switch (preset) {
    case 'this_month':
      return { from: getMonthStartYMD(todayYmd), to: todayYmd };
    case 'last_7':
      return { from: addCalendarDays(todayYmd, -6), to: todayYmd };
    case 'last_14':
      return { from: addCalendarDays(todayYmd, -13), to: todayYmd };
    default:
      return { from: getMonthStartYMD(todayYmd), to: todayYmd };
  }
}

export function validateEarningsRange(
  from: string,
  to: string,
  todayYmd = getShopTodayYMD(SHOP_BUSINESS_TIMEZONE)
): { ok: true } | { ok: false; code: string } {
  if (!isValidEarningsDateParam(from) || !isValidEarningsDateParam(to)) {
    return { ok: false, code: 'INVALID_DATE' };
  }
  if (from > to) {
    return { ok: false, code: 'FROM_AFTER_TO' };
  }
  if (to > todayYmd) {
    return { ok: false, code: 'FUTURE_END' };
  }
  const diffDays = daysBetweenInclusive(from, to);
  if (diffDays > MAX_RANGE_DAYS) {
    return { ok: false, code: 'RANGE_TOO_LONG' };
  }
  return { ok: true };
}

function daysBetweenInclusive(from: string, to: string): number {
  let days = 0;
  let cursor = from;
  while (cursor <= to) {
    days += 1;
    if (cursor === to) break;
    cursor = addCalendarDays(cursor, 1);
    if (days > MAX_RANGE_DAYS + 1) break;
  }
  return days;
}