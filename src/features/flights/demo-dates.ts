/**
 * Demo timezone policy (TD-012, OQ-003): relative flight dates are resolved
 * in the fixed demo timezone Asia/Kolkata (IST, UTC+05:30, no daylight
 * saving), never the server or visitor timezone. "Today" is the current
 * calendar date in that timezone at request time, so the UI and server can
 * never disagree across midnight. The fixed offset also keeps fixture
 * materialization deterministic without a timezone database.
 */
export const DEMO_TIMEZONE = "Asia/Kolkata";
export const DEMO_OFFSET_MINUTES = 330;
export const DEMO_OFFSET_SUFFIX = "+05:30";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Current calendar date (YYYY-MM-DD) in the demo timezone. */
export function todayInDemoTimezone(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: DEMO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";

  return `${year}-${month}-${day}`;
}

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  return {
    year: Number(ymd.slice(0, 4)),
    month: Number(ymd.slice(5, 7)),
    day: Number(ymd.slice(8, 10)),
  };
}

export function addDaysToYmd(ymd: string, days: number): string {
  const { year, month, day } = parseYmd(ymd);
  const shifted = new Date(Date.UTC(year, month - 1, day) + days * 86_400_000);

  return formatYmd(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
}

/** Weekday of a YYYY-MM-DD date: 0 = Sunday … 6 = Saturday. */
export function weekdayOfYmd(ymd: string): number {
  const { year, month, day } = parseYmd(ymd);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** True when the value is YYYY-MM-DD and a real calendar date. */
export function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return false;
  }

  const { year, month, day } = parseYmd(value);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day
  );
}

/**
 * Formats an instant as a demo-timezone ISO datetime (…+05:30). Used for
 * fixture departure/arrival times; all demo times carry the fixed offset.
 */
export function formatDemoDateTime(instantMs: number): string {
  const shifted = new Date(instantMs + DEMO_OFFSET_MINUTES * 60_000);

  const date = formatYmd(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
  const time = `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`;

  return `${date}T${time}${DEMO_OFFSET_SUFFIX}`;
}

/** Instant (ms) for a demo-local wall time on a YYYY-MM-DD date. */
export function demoLocalTimeToInstantMs(ymd: string, hhmm: string): number {
  const { year, month, day } = parseYmd(ymd);
  const hour = Number(hhmm.slice(0, 2));
  const minute = Number(hhmm.slice(3, 5));

  return (
    Date.UTC(year, month - 1, day, hour, minute) -
    DEMO_OFFSET_MINUTES * 60_000
  );
}
