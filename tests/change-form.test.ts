import { expect, test } from "vitest";

import { formOfEvent } from "../app/domain/change-form";
import type { EventDetails } from "../app/domain/event-details";
import { EMPTY_ROW, parseSubmission } from "../app/domain/submission";

const NOW = new Date("2027-01-01T10:00:00.000Z");
const EMAIL = "ana@example.test";
const event: EventDetails = {
  eventId: "5eed0000-0000-4000-8000-000000000001",
  title: "Ателие",
  category: "workshop",
  description: "Правим\nмаски.",
  venue: "Работилница",
  address: "ул. Примерна 1",
  area: "Лозенец",
  ageMin: 0,
  ageMax: 12,
  priceMin: 7.5,
  priceMax: 10,
  organiser: "Клуб",
  organiserUrl: "https://example.org/a?b=1",
  performances: [
    { startsAt: "2027-01-09T09:00:00Z", endsAt: "2027-01-09T10:30:00Z" },
    // In summer Sofia is one hour further from UTC.
    { startsAt: "2027-07-10T09:00:00Z", endsAt: null },
  ],
  lastPerformance: null,
  lastCheckedOn: null,
};
const again = (changes: Partial<EventDetails>) =>
  parseSubmission(formOfEvent({ ...event, ...changes }, EMAIL, NOW), NOW);

test("sent without a change, the form gives the same event", () => {
  expect(again({})).toEqual({
    mistakes: null,
    submission: {
      title: "Ателие",
      category: "workshop",
      description: "Правим\nмаски.",
      venue: "Работилница",
      address: "ул. Примерна 1",
      area: "Лозенец",
      age_min: 0,
      age_max: 12,
      price_min: 7.5,
      price_max: 10,
      organiser: "Клуб",
      organiser_url: "https://example.org/a?b=1",
      contact_email: EMAIL,
      performances: [
        {
          starts_at: "2027-01-09T09:00:00.000Z",
          ends_at: "2027-01-09T10:30:00.000Z",
        },
        { starts_at: "2027-07-10T09:00:00.000Z", ends_at: null },
      ],
    },
  });
});

test.each([
  ["free", 0, 0],
  ["one price", 8, 8],
  ["no price", null, null],
])("%s stays so", (_name, priceMin, priceMax) => {
  expect(again({ priceMin, priceMax }).submission).toMatchObject({
    price_min: priceMin,
    price_max: priceMax,
  });
});

test("what isn't stated is empty, and a date that has begun is left out", () => {
  const form = formOfEvent(
    {
      ...event,
      area: null,
      ageMax: null,
      organiserUrl: null,
      performances: [
        { startsAt: "2027-01-01T09:00:00Z", endsAt: "2027-01-01T11:00:00Z" },
      ],
    },
    EMAIL,
    NOW,
  );
  expect(form).toMatchObject({
    area: "",
    ageMax: "",
    organiserUrl: "",
    dates: [EMPTY_ROW],
  });
});
