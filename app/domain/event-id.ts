const FORMAT = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Whether an ID from an address is written as the site writes it. The database
 * also takes other spellings, which would give an event several addresses.
 */
export function isEventId(value: string): boolean {
  return FORMAT.test(value);
}
