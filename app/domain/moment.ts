// The year 0000 is left out because the database has no such year.
const FORMAT = /^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

/**
 * A moment from an address, or null unless it is written as `toISOString()`
 * writes it, is a real date and isn't later than `now`.
 */
export function parseMoment(value: string, now: Date): Date | null {
  const moment = exactMoment(value);
  return moment && moment <= now ? moment : null;
}

function exactMoment(value: string): Date | null {
  if (!FORMAT.test(value)) return null;
  const moment = new Date(value);
  // Date moves 30 February on to March instead of refusing it.
  if (Number.isNaN(moment.getTime()) || moment.toISOString() !== value) {
    return null;
  }
  return moment;
}

/** Whether it is a real date, written as YYYY-MM-DD. */
export function isDay(value: string): boolean {
  return exactMoment(`${value}T00:00:00.000Z`) !== null;
}

const sofiaClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The time of an ISO 8601 moment in Sofia, as HH:MM. */
export function sofiaTime(moment: string): string {
  return sofiaClock.format(new Date(moment));
}

/**
 * The moment of a date (YYYY-MM-DD) and a time (HH:MM) in Sofia, or null if
 * there is no such date or time, also because the clocks skip it in March. Of
 * the hour that comes twice in October it takes the first.
 */
export function sofiaMoment(day: string, time: string): Date | null {
  const clock = exactMoment(`${day}T${time}:00.000Z`);
  if (!clock) return null;
  // Sofia is 3 hours ahead of UTC in summer and 2 in winter. Summer comes
  // first, because in October it is the earlier of the two.
  for (const hoursAhead of [3, 2]) {
    const moment = new Date(clock.getTime() - hoursAhead * 60 * 60 * 1000);
    if (sofiaClock.format(moment) === time) return moment;
  }
  return null;
}
