/**
 * The sides of a part as wide as the screen. They keep its content in line with
 * the others, at most 1096 pixels wide.
 */
export const SIDES =
  "px-[max(1.125rem,calc(50%-34.25rem))] min-[47.5rem]:px-[max(2rem,calc(50%-34.25rem))]";

/**
 * The width of an event's own page and of the form for sending one: a column,
 * and from 68rem as wide as `SIDES` with its sides. Their padding is apart,
 * because the background of the dates goes over it on a phone.
 */
export const WIDE_WIDTH = "mx-auto max-w-xl min-[68rem]:max-w-[72.5rem]";
export const WIDE_SIDES = "px-4.5 min-[68rem]:px-8";

/** A short form on a wide page: in line with the header, but not as wide. */
export const SHORT_FORM = "max-w-150";

/** The width and sides of a page and of the header above it, to be in line. */
export const pageSides = (isWide: boolean) =>
  isWide ? `${WIDE_WIDTH} ${WIDE_SIDES}` : "mx-auto max-w-xl px-6";
