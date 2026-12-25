import { dayParts } from "../texts/bg";

/**
 * The classes of each size. With a year the number is smaller, so all pages of
 * one size have the same height.
 */
const sizes = {
  /** In the list of events; it grows on a wide screen. */
  large: {
    page: "min-w-26 rounded-xl rounded-br-[2.125rem] pb-2.5 text-[1.1875rem]/6 shadow-[0_4px_0_--alpha(var(--color-ink)/9%),0_8px_0_--alpha(var(--color-ink)/5%)] min-[56.25rem]:min-w-34 min-[56.25rem]:text-[1.4375rem]/7 before:-top-[7px] before:left-6 before:h-[17px] before:w-[7px] after:-top-[7px] after:right-6 after:h-[17px] after:w-[7px]",
    weekday:
      "rounded-t-xl pt-2.5 pb-1.5 text-[1.3125rem]/6 min-[56.25rem]:pt-3 min-[56.25rem]:text-[1.6875rem]/8",
    number: "text-[4.125rem]/16 min-[56.25rem]:text-[5.75rem]/22",
    numberWithYear: "text-[2.75rem]/11 min-[56.25rem]:text-[3.75rem]/15",
    year: "leading-5 min-[56.25rem]:leading-7",
  },
  /** On an event's page, beside the hours. */
  small: {
    page: "min-w-20 rounded-[0.5625rem] rounded-br-[1.5rem] pb-1.5 text-base/4.25 shadow-[0_3px_0_--alpha(var(--color-ink)/9%),0_6px_0_--alpha(var(--color-ink)/5%)] before:-top-[5px] before:left-4.5 before:h-3 before:w-[5px] after:-top-[5px] after:right-4.5 after:h-3 after:w-[5px]",
    weekday: "rounded-t-[0.5625rem] pt-1.75 pb-1 text-[1.0625rem]/4.5",
    number: "text-[2.5rem]/9.5",
    numberWithYear: "text-[1.625rem]/6",
    year: "leading-3.5",
  },
};

/**
 * The heading of a day, as a page of a tear-off calendar. Its text is that of
 * `formatDay`.
 */
export function CalendarPage({
  id,
  level: Heading = "h2",
  size = "large",
  className,
  day,
  asOf,
}: {
  id?: string;
  level?: "h2" | "h3";
  size?: keyof typeof sizes;
  /** Its place, which can't be static: the rings hang on it. */
  className: string;
  /** YYYY-MM-DD. */
  day: string;
  /** The moment the list was made for, as ISO 8601. */
  asOf: string;
}) {
  const { weekday, date, month, year } = dayParts(day, asOf);
  const classes = sizes[size];
  return (
    <Heading
      id={id}
      className={`w-fit bg-cream text-center whitespace-nowrap *:px-1 ${RINGS} ${classes.page} ${className}`}
    >
      <span className={`block bg-action text-white ${classes.weekday}`}>
        {weekday}
        {/* Not `sr-only`: then the comma is read as a word of its own. */}
        <span className="text-[0px]/0">, </span>
      </span>
      <span
        className={`block ${year === null ? classes.number : classes.numberWithYear}`}
      >
        {date}{" "}
      </span>
      <span className="block">
        {month}
        {year !== null && " "}
      </span>
      {year !== null && (
        <span className={`block ${classes.year}`}>{year}</span>
      )}
    </Heading>
  );
}

const RINGS =
  "before:absolute before:rounded-full before:bg-calendar-ring after:absolute after:rounded-full after:bg-calendar-ring";
