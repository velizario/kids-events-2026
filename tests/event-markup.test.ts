import { expect, test } from "vitest";

import type { EventDetails } from "../app/domain/event-details";
import { eventMarkup } from "../app/domain/event-markup";

const complete: EventDetails = {
  eventId: "5eed0000-0000-4000-8000-000000000001",
  title: "Приказка",
  category: "theatre",
  area: "Център",
  ageMin: 3,
  ageMax: 7,
  priceMin: 8,
  priceMax: 8,
  description: "Малко мече.",
  venue: "Куклен театър",
  address: "ул. Примерна 1",
  organiser: "Трупа",
  organiserUrl: "https://example.org/meche",
  performances: [
    { startsAt: "2027-01-09T08:30:00Z", endsAt: "2027-01-09T09:15:00Z" },
    { startsAt: "2027-07-10T08:30:00Z", endsAt: null },
  ],
  lastPerformance: null,
  lastCheckedOn: null,
};
const bare: EventDetails = {
  ...complete,
  area: null,
  ageMin: null,
  ageMax: null,
  priceMin: null,
  priceMax: null,
  description: null,
  venue: null,
  address: null,
  organiser: null,
  organiserUrl: null,
};
const markup = (changes: Partial<EventDetails> = {}) =>
  eventMarkup({ ...complete, ...changes }, "https://site.example/events/1", "София");

test("Event with two dates: each with Sofia's own difference from UTC", () => {
  const [winter, summer] = markup();
  expect(winter).toEqual({
    "@context": "https://schema.org",
    "@type": "Event",
    name: "Приказка",
    startDate: "2027-01-09T10:30:00+02:00",
    endDate: "2027-01-09T11:15:00+02:00",
    url: "https://site.example/events/1",
    description: "Малко мече.",
    typicalAgeRange: "3-7",
    location: {
      "@type": "Place",
      name: "Куклен театър",
      address: {
        "@type": "PostalAddress",
        streetAddress: "ул. Примерна 1",
        addressLocality: "София",
        addressCountry: "BG",
      },
    },
    organizer: {
      "@type": "Organization",
      name: "Трупа",
      url: "https://example.org/meche",
    },
    offers: {
      "@type": "Offer",
      price: 8,
      priceCurrency: "EUR",
      url: "https://example.org/meche",
    },
  });
  expect(summer.startDate).toBe("2027-07-10T11:30:00+03:00");
  expect(summer).not.toHaveProperty("endDate");
});

test("No price, nothing stated: it is left out", () => {
  expect(
    markup({ ...bare, performances: complete.performances.slice(1) }),
  ).toEqual([
    {
      "@context": "https://schema.org",
      "@type": "Event",
      name: "Приказка",
      startDate: "2027-07-10T11:30:00+03:00",
      url: "https://site.example/events/1",
    },
  ]);
});

test.each([
  [0, 0, { "@type": "Offer", price: 0 }],
  [5, 10, { "@type": "AggregateOffer", lowPrice: 5, highPrice: 10 }],
  [5, null, { "@type": "AggregateOffer", lowPrice: 5 }],
])("a price from %s to %s", (priceMin, priceMax, expected) => {
  const [{ offers }] = markup({ priceMin, priceMax, organiserUrl: null });
  expect(offers).toEqual({ ...expected, priceCurrency: "EUR" });
});

test.each([
  [4, null, "4-"],
  [null, 6, "0-6"],
  [5, 5, "5"],
])("ages from %s to %s", (ageMin, ageMax, expected) => {
  expect(markup({ ageMin, ageMax })[0].typicalAgeRange).toBe(expected);
});

test("a place without an address, and an address without a place", () => {
  expect(markup({ address: null })[0].location).toEqual({
    "@type": "Place",
    name: "Куклен театър",
  });
  expect(markup({ venue: null })[0].location).toMatchObject({
    name: "ул. Примерна 1",
  });
});

test("an event that is over has none", () => {
  expect(markup({ performances: [] })).toEqual([]);
});

test("Cancelled event: each date says so", () => {
  for (const entry of markup({ isCancelled: true })) {
    expect(entry).toHaveProperty(
      "eventStatus",
      "https://schema.org/EventCancelled",
    );
  }
  expect(markup()[0]).not.toHaveProperty("eventStatus");
});
