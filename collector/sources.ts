// The sources that a collection can read. Each needs a record of its
// permission (constitution, section 2), and a collection checks that it exists.
import { HOSTS } from "./puppet-theatre.ts";

export type Source = {
  /** Also the name in the database, so it must never change. */
  name: string;
  /** The record's path in the repository. */
  record: string;
  /** The only addresses that a collection asks. */
  origins: string[];
};

export const SOURCES: Source[] = [
  {
    name: "sofia-puppet-theatre",
    record: "docs/sources/sofia-puppet-theatre.md",
    origins: HOSTS.map((host) => `https://${host}`),
  },
];
