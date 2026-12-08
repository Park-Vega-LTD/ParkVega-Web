import { DAILY_OPEN_SEASONS, isOpenDate } from "@/lib/site";

/**
 * Food is pre-order only: guests pick a pickup slot on an open day, at least
 * PREORDER_LEAD_HOURS ahead. The API should enforce the same rules; these
 * keep the form from offering slots it would refuse.
 */
export const PREORDER_LEAD_HOURS = 12;
/** Orders can be cancelled up to this many hours before pickup. */
export const CANCEL_CUTOFF_HOURS = 12;
/** How long a food payment stays valid. */
export const PAYMENT_VALIDITY_MONTHS = 3;

/** Hourly pickup slots between 11am and 6pm; the value is the slot's start time. */
export const PICKUP_SLOTS = [11, 12, 13, 14, 15, 16, 17].map((hour) => ({
  value: `${String(hour).padStart(2, "0")}:00`,
  label: `${hourLabel(hour)} – ${hourLabel(hour + 1)}`,
}));

function hourLabel(hour: number) {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}${hour < 12 ? "am" : "pm"}`;
}

export function slotLabel(value: string) {
  return PICKUP_SLOTS.find((slot) => slot.value === value)?.label ?? value;
}

/** The slot's start as an instant, in Nigeria time (WAT, UTC+1), whatever the device's time zone. */
function slotStart(isoDate: string, time: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return Date.UTC(year, month - 1, day, hour - 1, minute);
}

/** Slots on the given day that are still at least PREORDER_LEAD_HOURS away. */
export function availableSlots(isoDate: string, now = Date.now()) {
  const earliest = now + PREORDER_LEAD_HOURS * 3_600_000;
  return PICKUP_SLOTS.filter((slot) => slotStart(isoDate, slot.value) >= earliest);
}

/**
 * True while an order can still be cancelled: pickup is at least
 * CANCEL_CUTOFF_HOURS away. Older orders may say "asap"; those count from the
 * first slot of the day, as the API does.
 */
export function canCancel(isoDate: string, time: string, now = Date.now()) {
  const start = slotStart(isoDate, time === "asap" ? PICKUP_SLOTS[0].value : time);
  return start - now >= CANCEL_CUTOFF_HOURS * 3_600_000;
}

/** Today's date in Nigeria as `YYYY-MM-DD`. */
function lagosToday(now: number) {
  return new Date(now + 3_600_000).toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** The next `count` open days that still have a pickup slot available. */
export function pickupDates(extraOpenDates?: string[], count = 7, now = Date.now()) {
  const dates: string[] = [];
  let cursor = lagosToday(now);
  for (let i = 0; dates.length < count && i < 60; i++, cursor = addDays(cursor, 1)) {
    if (isOpenDate(cursor, extraOpenDates) && availableSlots(cursor, now).length > 0) dates.push(cursor);
  }
  return dates;
}

/** The pickup rules, as shown to customers. Seasons that have ended are left out. */
export function preorderRules(now = Date.now()) {
  const today = lagosToday(now);
  const seasons = DAILY_OPEN_SEASONS.filter((season) => season.to >= today).map((season) => season.label);
  return [
    `Pre-order only: order at least ${PREORDER_LEAD_HOURS} hours before your pickup time.`,
    `Pickup Thursdays to Sundays, 11am – 6pm${seasons.length ? ` (open every day ${seasons.join(", ")})` : ""}. Choose a pickup slot at checkout.`,
    `Cancellations are accepted up to ${CANCEL_CUTOFF_HOURS} hours before your pickup time.`,
    `All payments are valid for ${PAYMENT_VALIDITY_MONTHS} months.`,
  ];
}
