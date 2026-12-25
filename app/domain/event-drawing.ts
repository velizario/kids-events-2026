/**
 * Which of a category's drawings an event has, from 0. It follows from the ID
 * alone, so the event has the same one on its cards and on its page. Without an
 * ID, as in a preview, it is the first.
 */
export function drawingNumber(
  eventId: string | undefined,
  drawings: number,
): number {
  let sum = 0;
  // A large prime keeps the numbers small and lets every character count.
  for (const character of eventId ?? "") {
    sum = (sum * 31 + character.charCodeAt(0)) % 1_000_003;
  }
  return sum % drawings;
}
