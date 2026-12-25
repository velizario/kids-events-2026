import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterAll, describe, expect, test, vi } from "vitest";

import { EventCardView } from "../app/components/event-card";
import type { EventCard } from "../app/domain/event-card";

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

  test("shows a price range, with two decimals only for cents", () => {
    expect(price(7.5, 12)).toBe("7,50–12 €");
    expect(price(8, 12.05)).toBe("8–12,05 €");
  });

  test("says free only when both prices are zero", () => {
    expect(price(0, 0)).toBe("Безплатно");
    expect(price(0, null)).toBe("от 0 €");
    expect(price(0, 5)).toBe("0–5 €");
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
