import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync("app/app.css", "utf8");

/**
 * The site's colours by name, without `--color-`: all of them, whatever their
 * name and however they are written, so that none goes unchecked.
 */
const colours: Record<string, string> = {
  white: "#ffffff",
  ...Object.fromEntries(
    [...css.matchAll(/--color-([^\s:]+)\s*:\s*([^;}]+)/g)].map(
      ([, name, value]) => [name, value.trim()],
    ),
  ),
};

const CARDS = ["rose", "yellow", "lilac", "blue", "peach", "green"].map(
  (name) => `card-${name}`,
);
const DAYS = ["sky", "cream", "pink"].map((name) => `day-${name}`);
/** Pages, white boxes, and what is chosen or needs an answer. */
const PAGES = ["cream", "white", "tile-sun"];
const LIGHT = [...PAGES, ...CARDS, ...DAYS, "sky"];

/** From 0 for black to 1 for white, as WCAG 2.2 defines it. */
function luminance(colour: string): number {
  expect(colour, "a colour that can be checked").toMatch(/^#[0-9a-f]{6}$/);
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const part = parseInt(colour.slice(start, start + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(name: string, background: string): number {
  const [dark, light] = [name, background]
    .map((one) => {
      expect(colours, "app/app.css has the colour").toHaveProperty([one]);
      return luminance(colours[one]);
    })
    .sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

const on = (name: string, backgrounds: string[]) =>
  backgrounds.map((background) => [name, background] as const);

test("contrast is computed as WCAG does", () => {
  expect(contrast("white", "white")).toBe(1);
  expect(luminance("#000000")).toBe(0);
  // The lightest grey that WCAG accepts on white, and the next one.
  expect(1.05 / (luminance("#767676") + 0.05)).toBeGreaterThan(4.5);
  expect(1.05 / (luminance("#777777") + 0.05)).toBeLessThan(4.5);
});

test("every card and day colour is checked here", () => {
  const names = Object.keys(colours).filter((name) => /^(card|day)-/.test(name));
  expect(names.sort()).toEqual([...CARDS, ...DAYS].sort());
});

test.each([
  ...on("ink", LIGHT),
  ...on("muted", LIGHT),
  // What is wrong in a form, and the site's name in the header.
  ...on("action", [...PAGES, "sky"]),
  // Buttons and the calendar's strip, the loading bar, and the footer.
  ...on("white", ["action", "ink", "footer"]),
])("Every card and day colour: %s can be read on %s", (text, background) => {
  expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
});

test.each([...on("action", LIGHT), ...on("white", ["footer"])])(
  "the outline of the focus in %s can be seen on %s",
  (outline, background) => {
    expect(contrast(outline, background)).toBeGreaterThanOrEqual(3);
  },
);
