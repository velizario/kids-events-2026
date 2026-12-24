import { describe, expect, test } from "vitest";

import type { EventPreview } from "../app/domain/submission-preview";
import {
  approvedEmail,
  refusedEmail,
  reviewEmail,
} from "../app/texts/emails-bg";
import { eventChanges } from "../app/texts/event-changes-bg";

const EVENT: EventPreview = {
  title: "Ателие за маски",
  category: "workshop",
  description: "Правим маски.",
  venue: "Работилница Пример",
  address: "ул. Примерна 1",
  area: null,
  ageMin: 4,
  ageMax: 7,
  priceMin: 8,
  priceMax: 8,
  organiser: "Клуб Пример",
  organiserUrl: null,
  performances: [{ startsAt: "2027-01-10T09:00:00Z", endsAt: null }],
  lastPerformance: null,
  lastCheckedOn: null,
};
const PAGE = "https://events.example.test/events/1";
const LINK = "https://events.example.test/review-event/2?code=abc";

describe("what a change changes", () => {
  test("nothing, however the database writes a moment", () => {
    const performances = [
      { startsAt: "2027-01-10T11:00:00+02:00", endsAt: null },
    ];
    expect(eventChanges(EVENT, { ...EVENT, performances })).toEqual([]);
  });

  test("each detail that differs, with both versions", () => {
    const changed = {
      ...EVENT,
      category: "theatre" as const,
      venue: "Нова зала",
      area: "Лозенец",
      ageMax: null,
      priceMin: 0,
      priceMax: 0,
      performances: [
        { startsAt: "2027-01-10T13:30:00Z", endsAt: "2027-01-10T14:30:00Z" },
        { startsAt: "2027-01-11T09:00:00Z", endsAt: null },
      ],
    };
    expect(
      eventChanges(EVENT, changed).map(({ label, before, after }) => [
        label,
        before,
        after,
      ]),
    ).toEqual([
      ["Вид", "Работилница", "Театър"],
      [
        "Дати и часове",
        "Неделя, 10 януари 2027 г., 11:00",
        "Неделя, 10 януари 2027 г., 15:30–16:30\nПонеделник, 11 януари 2027 г., 11:00",
      ],
      ["Място", "Работилница Пример", "Нова зала"],
      ["Район", "не е посочено", "Лозенец"],
      ["Възраст", "4–7 г.", "от 4 г."],
      ["Цена", "8 €", "Безплатно"],
    ]);
  });
});

describe("emails about a change", () => {
  const changed = { ...EVENT, venue: "Нова зала", description: "Друго." };

  test("the admin's: that it is a change, what differs, and the page", () => {
    const { subject, text } = reviewEmail(changed, LINK, {
      event: EVENT,
      url: PAGE,
    });
    expect(subject).toBe("Промяна за преглед: Ателие за маски");
    for (const part of [
      LINK,
      PAGE,
      "Място: беше „Работилница Пример“, ще стане „Нова зала“",
      "Описание: променено",
      "Друго.",
    ]) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain("Правим маски.");
  });

  test("a line break in a changed detail starts no new line", () => {
    const { text } = reviewEmail({ ...EVENT, venue: "А\nБ" }, LINK, {
      event: EVENT,
      url: PAGE,
    });
    expect(text).toContain("ще стане „А Б“");
  });

  // The event can be hidden, so nothing says what is public.
  test("approved: leads to where the organiser sees their event", () => {
    const { subject, text } = approvedEmail(EVENT.title, PAGE, true);
    expect(subject).toBe("Промяната е приета: Ателие за маски");
    expect(text).toContain(PAGE);
  });

  test("refused: the old details stay", () => {
    const { subject, text } = refusedEmail(EVENT.title, "Неясно", true);
    expect(subject).toBe("Промяната не беше приета: Ателие за маски");
    expect(text).toContain("Причина: Неясно");
    expect(text).toContain("старите данни");
  });
});
