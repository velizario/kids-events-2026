import { dayParts } from "../texts/bg";

/**
 * The heading of a day, as a page of a tear-off calendar. Its text is that of
 * `formatDay`. With a year the number is smaller, so all pages have the same
 * height.
 */
export function CalendarPage({
  id,
  day,
  asOf,
}: {
  id: string;
  /** YYYY-MM-DD. */
  day: string;
  /** The moment the list was made for, as ISO 8601. */
  asOf: string;
}) {
  const { weekday, date, month, year } = dayParts(day, asOf);
  const numberSize =
    year === null
      ? "text-[4.125rem]/16 min-[900px]:text-[5.75rem]/22"
      : "text-[2.75rem]/11 min-[900px]:text-[3.75rem]/15";
  return (
    <h2
      id={id}
      className={`relative w-26 rounded-xl rounded-br-[2.125rem] bg-cream pb-2.5 text-center text-[1.1875rem]/6 whitespace-nowrap shadow-[0_4px_0_--alpha(var(--color-ink)/9%),0_8px_0_--alpha(var(--color-ink)/5%)] min-[900px]:w-34 min-[900px]:text-[1.4375rem]/7 ${RINGS}`}
    >
      <span className="block rounded-t-xl bg-action pt-2.5 pb-1.5 text-[1.3125rem]/6 text-white min-[900px]:pt-3 min-[900px]:text-[1.6875rem]/8">
        {weekday}
        {/* Not `sr-only`: then the comma is read as a word of its own. */}
        <span className="text-[0px]/0">, </span>
      </span>
      <span className={`block ${numberSize}`}>{date} </span>
      <span className="block">
        {month}
        {year !== null && " "}
      </span>
      {year !== null && (
        <span className="block leading-5 min-[900px]:leading-7">{year}</span>
      )}
    </h2>
  );
}

const RINGS =
  "before:absolute before:-top-[7px] before:left-6 before:h-[17px] before:w-[7px] before:rounded-full before:bg-calendar-ring after:absolute after:-top-[7px] after:right-6 after:h-[17px] after:w-[7px] after:rounded-full after:bg-calendar-ring";
