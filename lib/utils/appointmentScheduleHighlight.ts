import {
  isAppointmentOutsideShopSchedule,
  parseAppointmentInstant,
  type WorkingHoursMap,
  type LunchHoursMap,
  type BlockedDateRange,
} from '@/lib/utils/shopHours';

export type ShopScheduleContext = {
  workingHours?: WorkingHoursMap;
  lunchStart?: string;
  lunchEnd?: string;
  lunchHours?: LunchHoursMap;
  blockedDates?: BlockedDateRange[];
};

/** Active booking that does not fit the shop's current schedule (hours, lunch, blocked). */
export function isActiveAppointmentOutsideShopSchedule(
  app: { startTime: string; endTime: string; status: string },
  shop: ShopScheduleContext | undefined
): boolean {
  if (!shop?.workingHours) return false;
  if (app.status !== 'PENDING' && app.status !== 'CONFIRMED') return false;

  const start = parseAppointmentInstant(app.startTime);
  const end = parseAppointmentInstant(app.endTime);
  const firstLunch =
    shop.lunchHours != null
      ? (Object.values(shop.lunchHours).find((l) => l) ?? undefined)
      : undefined;

  return isAppointmentOutsideShopSchedule(
    shop.workingHours,
    shop.lunchStart ?? firstLunch?.start,
    shop.lunchEnd ?? firstLunch?.end,
    start,
    end,
    shop.blockedDates,
    shop.lunchHours
  );
}