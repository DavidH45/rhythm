export function isValidTimeZone(zone: string): boolean {
  // Intl also accepts offsets such as "+01:00", which are not IANA zones.
  if (!zone || /^[+-]/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// Building a formatter is far slower than using one; statistics call this per log.
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let value = formatters.get(timeZone);
  if (!value) {
    value = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, value);
  }
  return value;
}

/** Milliseconds the zone is ahead of UTC at this instant. */
function zoneOffset(instant: number, timeZone: string): number {
  const parts = formatter(timeZone).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wall - Math.floor(instant / 1000) * 1000;
}

/** The instant for a wall-clock time (written as if it were UTC) in the zone. */
function zonedInstant(wall: number, timeZone: string): Date {
  // Two passes settle the offset when a DST change falls nearby. A time the
  // clocks skip moves forward an hour.
  const guess = wall - zoneOffset(wall, timeZone);
  const other = wall - zoneOffset(guess, timeZone);
  return new Date(other + zoneOffset(other, timeZone) === wall ? other : Math.max(guess, other));
}

/** Wall-clock time in the zone, written as if it were UTC. */
const wallClock = (instant: Date, timeZone: string) =>
  new Date(instant.getTime() + zoneOffset(instant.getTime(), timeZone)).toISOString();

/** Calendar day and hour (0-23) of this instant in the zone. */
export function localDayHour(instant: Date, timeZone: string): { day: string; hour: number } {
  const wall = wallClock(instant, timeZone);
  return { day: wall.slice(0, 10), hour: Number(wall.slice(11, 13)) };
}

/** "YYYY-MM-DD": the calendar day containing this instant in the zone. */
export const dayKey = (instant: Date | string, timeZone: string): string =>
  wallClock(new Date(instant), timeZone).slice(0, 10);

/** Calendar arithmetic on day keys; no time zone involved. */
export function addDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** The UTC instant at which this calendar day begins in the zone. */
export const dayStart = (key: string, timeZone: string): Date => zonedInstant(Date.parse(`${key}T00:00:00Z`), timeZone);

/** The UTC instant at which the calendar day containing `now` began in the zone. */
export const zonedDayStart = (now: Date, timeZone: string): Date => dayStart(dayKey(now, timeZone), timeZone);

/** Value for a datetime-local input, shown in the owner's zone. */
export const toLocalInput = (iso: string, timeZone: string): string => wallClock(new Date(iso), timeZone).slice(0, 16);

/** The instant a datetime-local value means in the owner's zone. */
export const fromLocalInput = (value: string, timeZone: string): Date => zonedInstant(Date.parse(`${value}Z`), timeZone);
