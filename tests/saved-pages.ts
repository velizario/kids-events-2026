import { readdirSync, readFileSync } from "node:fs";

const FOLDER = new URL("sources/puppet-theatre/", import.meta.url);

/** A saved page of the Sofia Puppet Theatre, by its file name. */
export function savedPage(name: string): string {
  return new TextDecoder("windows-1251").decode(
    readFileSync(new URL(`${name}.html`, FOLDER)),
  );
}

/** The saved page that belongs to an address of the theatre. */
export function savedPageAt(address: string): string {
  const { pathname, searchParams } = new URL(address);
  const show = /___(\d+)$/.exec(pathname)?.[1];
  const start = show
    ? `show-${show}-`
    : `programme-${searchParams.get("year")}-${searchParams.get("month")}.`;
  const file = readdirSync(FOLDER).find((name) => name.startsWith(start));
  if (!file) throw new Error(`No saved page for ${address}`);
  return savedPage(file.replace(".html", ""));
}
