/** The last page of the event list that can be asked for. */
export const MAX_PAGE = 400;

/** A page number from an address, or null unless it is 1 to 400 in plain digits. */
export function parsePageNumber(value: string): number | null {
  if (!/^[1-9][0-9]{0,2}$/.test(value)) return null;
  const page = Number(value);
  return page <= MAX_PAGE ? page : null;
}
