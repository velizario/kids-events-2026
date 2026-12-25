/**
 * The sides of a part as wide as the screen. They keep its content in line with
 * the others, at most 1096 pixels wide.
 */
export const SIDES =
  "px-[max(1.125rem,calc(50%-34.25rem))] min-[47.5rem]:px-[max(2rem,calc(50%-34.25rem))]";

/**
 * The width of an event's own page, and of the header above it: a column, and
 * from 68rem as wide as `SIDES` with its sides. Their padding is apart, because
 * the background of the dates goes over it on a phone.
 */
export const EVENT_WIDTH = "mx-auto max-w-xl min-[68rem]:max-w-[72.5rem]";
export const EVENT_SIDES = "px-4.5 min-[68rem]:px-8";
