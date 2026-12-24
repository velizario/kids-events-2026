// The sources that a collection can read. Each needs a record of its
// permission (constitution, section 2), and a collection checks that it exists.
import { HOSTS, readEvents } from "./puppet-theatre.ts";
import type { Source } from "./source.ts";

export const SOURCES: Source[] = [
  {
    name: "sofia-puppet-theatre",
    record: "docs/sources/sofia-puppet-theatre.md",
    permittedOn: "2026-12-23",
    origins: HOSTS.map((host) => `https://${host}`),
    readEvents,
  },
];
