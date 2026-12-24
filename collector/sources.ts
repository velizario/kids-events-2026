// The sources that a collection can read. Each needs a record of its
// permission (constitution, section 2), and a collection checks that it exists.
import * as opera from "./opera.ts";
import { HOSTS, readEvents } from "./puppet-theatre.ts";
import type { Source } from "./source.ts";
import * as theatreSofia from "./theatre-sofia.ts";

export const SOURCES: Source[] = [
  {
    name: "sofia-puppet-theatre",
    record: "docs/sources/sofia-puppet-theatre.md",
    permittedOn: "2026-12-23",
    origins: HOSTS.map((host) => `https://${host}`),
    readEvents,
  },
  {
    name: "sofia-opera",
    record: "docs/sources/sofia-opera.md",
    permittedOn: null,
    origins: [opera.SITE],
    readEvents: opera.readEvents,
  },
  {
    name: "sofia-theatre",
    record: "docs/sources/sofia-theatre.md",
    permittedOn: null,
    origins: [theatreSofia.SITE],
    readEvents: theatreSofia.readEvents,
  },
];
