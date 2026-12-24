import type { Log, Month, Source } from "../collector/source";

/**
 * Lets a source read saved pages for these months. `pageAt` gives the page at
 * an address, and `changed` may change its text first.
 */
export async function readSaved(
  source: Source,
  pageAt: (url: string) => string,
  {
    months,
    startedAt,
    changed = (html) => html,
  }: {
    months: Month[];
    startedAt: string;
    changed?: (html: string, url: string) => string;
  },
) {
  const requested: string[] = [];
  const log: Record<string, unknown>[] = [];
  const note: Log = (message, details) => log.push({ message, ...details });
  const events = await source.readEvents({
    read: async (url, reader) => {
      if (requested.includes(url)) throw new Error(`${url}: asked twice`);
      requested.push(url);
      return reader(changed(pageAt(url), url));
    },
    months,
    startedAt,
    log: note,
  });
  return { events, requested, log };
}
