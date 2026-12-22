// The year 0000 is left out because the database has no such year.
const FORMAT = /^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

/**
 * A moment from an address, or null unless it is written as `toISOString()`
 * writes it, is a real date and isn't later than `now`.
 */
export function parseMoment(value: string, now: Date): Date | null {
  if (!FORMAT.test(value)) return null;
  const moment = new Date(value);
  // Date moves 30 February on to March instead of refusing it.
  if (Number.isNaN(moment.getTime()) || moment.toISOString() !== value) {
    return null;
  }
  return moment <= now ? moment : null;
}
