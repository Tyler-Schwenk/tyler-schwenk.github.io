const FAHRENHEIT_PER_CELSIUS = 1.8;
const FAHRENHEIT_OFFSET = 32;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;
/** what the page shows when there's no value. */
export const NO_VALUE = "--";

/**
 * converts a temperature for display. the backend stores celsius, the page shows fahrenheit.
 *
 * @param {number} tempC - temperature in celsius.
 * @returns {number} the temperature in fahrenheit.
 */
export const toFahrenheit = (tempC: number): number => tempC * FAHRENHEIT_PER_CELSIUS + FAHRENHEIT_OFFSET;

/**
 * formats a temperature, like "2,345 °F".
 *
 * @param {number | null} tempC - temperature in celsius, or null for no value.
 * @returns {string} the formatted temperature.
 */
export const formatTemp = (tempC: number | null): string =>
  tempC === null ? NO_VALUE : `${Math.round(toFahrenheit(tempC)).toLocaleString()} °F`;

/**
 * formats a rate of rise, like "+212 °F/hr". rates are differences, so no fahrenheit offset.
 *
 * @param {number | null} rateC - degrees c per hour, or null for no value.
 * @returns {string} the formatted rate, signed.
 */
export const formatRate = (rateC: number | null): string => {
  if (rateC === null) return NO_VALUE;
  const rate = Math.round(rateC * FAHRENHEIT_PER_CELSIUS);
  return `${rate > 0 ? "+" : ""}${rate.toLocaleString()} °F/hr`;
};

/**
 * formats a length of time, like "14 hr 5 min".
 *
 * @param {number} ms - the length in milliseconds.
 * @returns {string} the formatted length.
 */
export const formatDuration = (ms: number): string => {
  const totalMinutes = Math.max(0, Math.round(ms / MS_PER_MINUTE));
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`;
};

/**
 * formats how long ago something was, like "3 hours ago".
 *
 * @param {number} ms - how long ago, in milliseconds.
 * @returns {string} the formatted time.
 */
export const formatAgo = (ms: number): string => {
  const minutes = Math.floor(ms / MS_PER_MINUTE);
  if (minutes < 1) return "just now";
  if (minutes < MINUTES_PER_HOUR) return `${minutes} min ago`;
  if (minutes < MINUTES_PER_DAY) {
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  }
  const days = Math.floor(minutes / MINUTES_PER_DAY);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
};

/**
 * formats a date, like "Nov 2, 2026".
 *
 * @param {string | number} when - an iso string or epoch ms.
 * @returns {string} the formatted date, in the viewer's timezone.
 */
export const formatDate = (when: string | number): string =>
  new Date(when).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

/**
 * formats a date without the year, like "Nov 2", for tight spots like chart legends.
 *
 * @param {string | number} when - an iso string or epoch ms.
 * @returns {string} the formatted date, in the viewer's timezone.
 */
export const formatShortDate = (when: string | number): string =>
  new Date(when).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/**
 * what to call a firing: Jude's name for it, or its start date until he names it.
 *
 * @param {{ name: string | null; started_at: string }} firing - the firing.
 * @param {boolean} [short] - drop the year from the date, for chart legends.
 * @returns {string} like "Bisque #4" or "Nov 2, 2026".
 */
export const firingLabel = (firing: { name: string | null; started_at: string }, short = false): string =>
  firing.name ?? (short ? formatShortDate(firing.started_at) : formatDate(firing.started_at));

/**
 * formats a date and time, like "Nov 2, 8:07 AM".
 *
 * @param {string | number} when - an iso string or epoch ms.
 * @returns {string} the formatted moment, in the viewer's timezone.
 */
export const formatDateTime = (when: string | number): string =>
  new Date(when).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** how long a datetime-local value is: "2026-11-02T08:07". */
const LOCAL_INPUT_LENGTH = 16;

/**
 * turns a moment into what a datetime-local input shows, in the viewer's timezone.
 *
 * @param {Date} when - the moment.
 * @returns {string} like "2026-11-02T08:07".
 */
export const toLocalInput = (when: Date): string =>
  new Date(when.getTime() - when.getTimezoneOffset() * MS_PER_MINUTE).toISOString().slice(0, LOCAL_INPUT_LENGTH);
