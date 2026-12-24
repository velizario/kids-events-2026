import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterAll, describe, expect, test, vi } from "vitest";

import { EventCardView } from "../app/components/event-card";
import type { EventCard, EventCategory } from "../app/domain/event-card";

// A machine in Sofia would hide a missing time zone, so these tests run as if
// elsewhere. Hoisted, because a date formatter keeps the zone it was built in
// and the card's one is built on import.
const machineZone = vi.hoisted(() => {
  const zone = process.env.TZ;
  process.env.TZ = "America/New_York";
  return zone;
});

afterAll(() => {
  if (machineZone === undefined) delete process.env.TZ;
  else process.env.TZ = machineZone;
});

// 10:30–11:15 in Sofia, which is two hours ahead of UTC in December.
const complete: EventCard = {
  eventId: "1",
  day: "2026-12-26",
  title: "Приказка за снежното мече",
  category: "theatre",
  area: "Център",
  ageMin: 3,
  ageMax: 7,
  priceMin: 8,
  priceMax: 8,
  performances: [
    { startsAt: "2026-12-26T08:30:00Z", endsAt: "2026-12-26T09:15:00Z" },
  ],
};

function render(changes: Partial<EventCard> = {}): string {
  return renderToStaticMarkup(
    // A link needs a router around it.
    createElement(
      MemoryRouter,
      null,
      createElement(EventCardView, {
        card: { ...complete, ...changes },
        colour: "rose",
      }),
    ),
  );
}

function textOf(html: string, tag: string): string | undefined {
  const inner = html.match(new RegExp(`<${tag}[^>]*>(.*?)</${tag}>`))?.[1];
  return inner?.replace(/<[^>]*>/g, "");
}

/** The line of facts as a visitor reads it: times, ages, area, price. */
function facts(changes: Partial<EventCard> = {}): string[] | undefined {
  return textOf(render(changes), "p")?.split(" · ");
}

const times = (changes: Partial<EventCard>) => facts(changes)?.[0];
const ages = (ageMin: number | null, ageMax: number | null) =>
  facts({ ageMin, ageMax })?.[1];
const price = (priceMin: number | null, priceMax: number | null) =>
  facts({ priceMin, priceMax })?.[3];

describe("event card", () => {
  test("shows everything about a complete event", () => {
    const html = render();

    expect(textOf(html, "h3")).toBe("Приказка за снежното мече");
    expect(textOf(html, "p")).toBe("10:30–11:15 · 3–7 г. · Център · 8 €");
  });

  test("says which details are not stated and invents none", () => {
    const html = render({
      area: null,
      ageMin: null,
      ageMax: null,
      priceMin: null,
      priceMax: null,
      performances: [{ startsAt: "2026-12-26T09:00:00Z", endsAt: null }],
    });

    expect(textOf(html, "p")).toBe(
      "11:00 · възраст: не е посочена · район: не е посочен · цена: не е посочена",
    );
  });

  test("shows open-ended ages", () => {
    expect(ages(5, null)).toBe("от 5 г.");
    expect(ages(null, 6)).toBe("до 6 г.");
  });

  test("shows one age when the youngest and the oldest are the same", () => {
    expect(ages(5, 5)).toBe("5 г.");
  });

  test("shows a price range, with two decimals only for cents", () => {
    expect(price(7.5, 12)).toBe("7,50–12 €");
    expect(price(8, 12.05)).toBe("8–12,05 €");
  });

  test("shows one price when the lowest and the highest are the same", () => {
    expect(price(7.5, 7.5)).toBe("7,50 €");
  });

  test("shows only a lowest price as a starting price", () => {
    expect(price(8, null)).toBe("от 8 €");
  });

  test("writes only a price that is stated in large letters", () => {
    const lastFact = (changes: Partial<EventCard>) =>
      render(changes).match(/<span class="([^"]*)">[^<]*<\/span><\/p>/)![1];

    expect(lastFact({})).toContain("font-heading");
    // Only a highest price isn't shown as a price.
    expect(price(null, 10)).toBe("цена: не е посочена");
    expect(lastFact({ priceMin: null, priceMax: 10 })).not.toContain(
      "font-heading",
    );
  });

  test("says free only when both prices are zero", () => {
    expect(price(0, 0)).toBe("Безплатно");
    expect(price(0, null)).toBe("от 0 €");
    expect(price(0, 5)).toBe("0–5 €");
  });

  test("separates several performances", () => {
    expect(
      times({
        performances: [
          { startsAt: "2026-12-26T09:00:00Z", endsAt: "2026-12-26T10:00:00Z" },
          { startsAt: "2026-12-26T14:00:00Z", endsAt: "2026-12-26T15:00:00Z" },
        ],
      }),
    ).toBe("11:00–12:00, 16:00–17:00");
  });

  test("gives each time in a machine-readable form", () => {
    const html = render();

    expect(html).toContain('<time dateTime="2026-12-26T08:30:00Z">10:30</time>');
    expect(html).toContain('<time dateTime="2026-12-26T09:15:00Z">11:15</time>');
  });

  test.each([
    ["winter", "2026-12-25T22:30:00Z", "00:30"],
    ["summer", "2027-03-28T08:00:00Z", "11:00"],
    ["afternoon", "2026-12-26T16:05:00Z", "18:05"],
  ])("shows Sofia time in 24 hours (%s)", (_, startsAt, shown) => {
    expect(times({ performances: [{ startsAt, endsAt: null }] })).toBe(shown);
  });

  test.each<[EventCategory, string]>([
    ["theatre", "🎭"],
    ["workshop", "🎨"],
    ["concert", "🎻"],
    ["museum", "🔭"],
    ["festival", "🎪"],
    ["sport", "⚽"],
    ["other", "⭐"],
  ])("has a picture for %s, hidden from screen readers", (category, emoji) => {
    const html = render({ category });

    expect(html).toMatch(
      new RegExp(`<div aria-hidden="true"[^>]*>${emoji}</div>`),
    );
    expect(html.split(emoji)).toHaveLength(2);
  });

  test("has one link, named by the title, to the event's page", () => {
    const html = render();

    const links = [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)];
    expect(links).toHaveLength(1);
    const [[link, attributes, name]] = links;
    expect(name).toBe("Приказка за снежното мече");
    expect(attributes).toContain('href="/events/1"');
    expect(attributes).not.toContain("aria-");
    expect(html.match(/<h3[^>]*>(.*?)<\/h3>/)?.[1]).toBe(link);
    expect(html).not.toContain("<button");
  });
});
