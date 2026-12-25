import { readdirSync, readFileSync } from "node:fs";
import { parse } from "node-html-parser";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";

import { EventPicture } from "../app/components/event-picture";
import type { EventCategory } from "../app/domain/event-card";

const FOLDER = new URL("../app/drawings/", import.meta.url);

function pictureOf(category: EventCategory, eventId?: string) {
  const html = renderToStaticMarkup(
    createElement(EventPicture, { category, eventId, size: "h-28" }),
  );
  return parse(html).querySelectorAll("img");
}

const fileOf = (category: EventCategory, eventId?: string) =>
  pictureOf(category, eventId)[0].getAttribute("src")!.split("/").at(-1);

const ids = Array.from({ length: 30 }, (_, number) => `event-${number}`);

test.each<EventCategory>([
  "theatre",
  "workshop",
  "concert",
  "museum",
  "festival",
  "sport",
  "other",
])("%s has three drawings of its own", (category) => {
  const files = new Set(ids.map((id) => fileOf(category, id)));

  expect(files.size).toBe(3);
  for (const file of files) {
    expect(file).toMatch(new RegExp(`^${category}-[a-z-]+\\.svg$`));
  }
  // As in the preview of an event that isn't stored yet.
  expect(files).toContain(fileOf(category));
});

test("screen readers don't get the picture, and its size is known", () => {
  const pictures = pictureOf("theatre", "event-1");

  expect(pictures).toHaveLength(1);
  expect(pictures[0].attributes).toMatchObject({
    alt: "",
    width: "160",
    height: "100",
    loading: "lazy",
    decoding: "async",
  });
});

test("the drawings are small and hold only shapes", () => {
  const files = readdirSync(FOLDER);

  expect(files).toHaveLength(21);
  for (const file of files) {
    const drawing = readFileSync(new URL(file, FOLDER), "utf8");
    expect(drawing.length, file).toBeLessThan(3_000);
    expect(drawing, file).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 160 100"/,
    );
    expect(drawing.replace(/ xmlns="[^"]*"/, ""), file).not.toMatch(
      /https?:|\bid=|href|url\(|<(?:text|script|style|image|metadata|!)|data:/,
    );
  }
});
