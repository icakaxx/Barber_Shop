/**
 * Minimal checks for working-hours / calendar compatibility helpers.
 * Run: node scripts/shopHours.scheduleCompat.mjs
 */
import assert from 'node:assert/strict';
import {
  appointmentRepresentedOnCalendarGrid,
  appointmentEndExceedsShopClose,
  validateSlotAgainstShop,
  shopLocalDateTimeToUtc,
  getShopCalendarTimeSlots,
} from '../lib/utils/shopHours.ts';

const workingHours1730 = {
  mon: { open: '09:00', close: '17:30' },
  tue: { open: '09:00', close: '17:30' },
  wed: { open: '09:00', close: '17:30' },
  thu: { open: '09:00', close: '17:30' },
  fri: { open: '09:00', close: '17:30' },
  sat: { open: '09:00', close: '17:30' },
  sun: null,
};

const dateStr = '2026-03-11'; // Wednesday
const timeSlots = getShopCalendarTimeSlots(dateStr, workingHours1730);
assert(!timeSlots.includes('17:30'), '17:30 start should not be on grid when close is 17:30');
assert(timeSlots.includes('17:00'), '17:00 start should remain on grid');

const apt1730 = shopLocalDateTimeToUtc(dateStr, '17:30');
const aptEnd1800 = shopLocalDateTimeToUtc(dateStr, '18:00');
assert(
  !appointmentRepresentedOnCalendarGrid(dateStr, timeSlots, apt1730, aptEnd1800),
  '17:30–18:00 should not overlap any grid slot'
);

const apt1700 = shopLocalDateTimeToUtc(dateStr, '17:00');
assert(
  appointmentRepresentedOnCalendarGrid(dateStr, timeSlots, apt1700, aptEnd1800),
  '17:00–18:00 should overlap 17:00 slot'
);
assert(
  appointmentEndExceedsShopClose(dateStr, aptEnd1800, workingHours1730),
  'end at 18:00 exceeds close 17:30'
);

const newSlot = validateSlotAgainstShop(
  workingHours1730,
  undefined,
  undefined,
  apt1730,
  aptEnd1800
);
assert(newSlot.ok === false && newSlot.code === 'OUTSIDE_HOURS', 'new 17:30–18:00 should fail validation');

const okSlot = validateSlotAgainstShop(
  workingHours1730,
  undefined,
  undefined,
  apt1700,
  shopLocalDateTimeToUtc(dateStr, '17:30')
);
assert(okSlot.ok === true, '17:00–17:30 should validate when close is 17:30');

const workingHours1800 = {
  ...workingHours1730,
  wed: { open: '09:00', close: '18:00' },
};
const apt1800 = shopLocalDateTimeToUtc(dateStr, '18:00');
const apt1900 = shopLocalDateTimeToUtc(dateStr, '19:00');
assert(
  validateSlotAgainstShop(workingHours1800, undefined, undefined, apt1700, apt1800).ok === true,
  '17:00–18:00 fits close 18:00'
);
assert(
  validateSlotAgainstShop(workingHours1800, undefined, undefined, apt1700, apt1900).ok === false,
  '17:00–19:00 outside close 18:00'
);
assert(
  validateSlotAgainstShop(workingHours1800, undefined, undefined, apt1800, apt1900).ok === false,
  '18:00–19:00 outside close 18:00'
);
const slotStart1730 = shopLocalDateTimeToUtc(dateStr, '17:30');
const apt1830 = shopLocalDateTimeToUtc(dateStr, '18:30');
assert(
  validateSlotAgainstShop(workingHours1800, undefined, undefined, slotStart1730, apt1830).ok === false,
  '17:30–18:30 outside close 18:00'
);

console.log('shopHours.scheduleCompat: all checks passed');