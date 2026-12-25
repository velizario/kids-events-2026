import { drawingNumber } from "./event-drawing";

export type DayColour = "sky" | "cream" | "pink";
export type CardColour =
  | "rose"
  | "yellow"
  | "lilac"
  | "blue"
  | "peach"
  | "green";

/*
 * The colours mean nothing. In the list they go by the place, which only grows
 * at its end, so what is shown keeps its colour.
 */
const DAY_COLOURS: DayColour[] = ["sky", "cream", "pink"];

/** Without those that are too close to the day's own colour. */
const CARD_COLOURS: Record<DayColour, CardColour[]> = {
  sky: ["rose", "yellow", "lilac", "peach", "green"],
  cream: ["blue", "rose", "green", "lilac"],
  pink: ["yellow", "green", "blue", "lilac"],
};

const inTurn = <T>(colours: T[], place: number): T =>
  colours[place % colours.length];

/** The background of a day, by its place on the page from 0. */
export function dayColour(place: number): DayColour {
  return inTurn(DAY_COLOURS, place);
}

/** A card's colour, by its day's place on the page and its own in the day. */
export function cardColour(dayPlace: number, place: number): CardColour {
  return inTurn(CARD_COLOURS[dayColour(dayPlace)], place);
}

/**
 * The card's colour on an event's own page, which is `cream`. It follows from
 * the ID like the drawing, so it can differ from the card in the list. Without
 * an ID, as in a preview, it is the first.
 */
export function eventColour(eventId: string | undefined): CardColour {
  const colours = CARD_COLOURS.cream;
  return colours[drawingNumber(eventId, colours.length)];
}
