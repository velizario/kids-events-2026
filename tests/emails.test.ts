import { parse } from "node-html-parser";
import { describe, expect, test } from "vitest";

import type { EventPreview } from "../app/domain/submission-preview";
import { texts } from "../app/texts/bg";
import {
  aboutSource,
  approvedEmail,
  refusedEmail,
  reviewEmail,
} from "../app/texts/emails-bg";
import { CONTACT_EMAIL } from "../app/texts/privacy-bg";
import { SOURCES } from "../collector/sources";

const LINK =
  "https://events.example.test/review-event/5eed0000-0000-4000-8000-000000000001?code=abc";
const EVENT_URL =
  "https://events.example.test/events/5eed0000-0000-4000-8000-000000000001";

const EVENT: EventPreview = {
  title: "Ателие за маски",
  category: "workshop",
  description: "Децата правят маски.\nНосете ножици.",
  venue: "Работилница Пример",
  address: "ул. Примерна 1",
  area: "Красна поляна",
  ageMin: 4,
  ageMax: 7,
  priceMin: 7.5,
  priceMax: 12,
  organiser: "Клуб Пример",
  organiserUrl: "https://example.test/maski?a=1&b=2",
  performances: [
    { startsAt: "2027-01-10T09:00:00Z", endsAt: "2027-01-10T10:15:00Z" },
    { startsAt: "2027-01-10T12:00:00Z", endsAt: null },
    { startsAt: "2027-07-01T21:30:00Z", endsAt: null },
  ],
  lastPerformance: null,
  lastCheckedOn: null,
};

const UNKNOWN: EventPreview = {
  ...EVENT,
  description: null,
  venue: null,
  address: null,
  area: null,
  ageMin: null,
  ageMax: null,
  priceMin: null,
  priceMax: null,
  organiser: null,
  organiserUrl: null,
};

/** What a person reads in the HTML, with a line for each `<br>`. */
const shown = (html: string) =>
  parse(html.replaceAll("<br>", "\n")).querySelector("body")!.text;

const links = (html: string) =>
  parse(html)
    .querySelectorAll("a")
    .map((link) => [link.text, link.getAttribute("href")]);

describe("the email to the admin", () => {
  test("holds every detail as the event's page names it, in both forms", () => {
    const { subject, text, html } = reviewEmail(EVENT, LINK);

    expect(subject).toBe("Ново събитие за преглед: Ателие за маски");
    for (const body of [text, shown(html)]) {
      for (const line of [
        "Заглавие: Ателие за маски",
        "Вид: Работилница",
        // In Sofia, where the last one is already on the next day.
        "Неделя, 10 януари 2027 г., 11:00–12:15, 14:00",
        "Петък, 2 юли 2027 г., 00:30",
        "Място: Работилница Пример",
        "Адрес: ул. Примерна 1",
        "Район: Красна поляна",
        "Възраст: 4–7 г.",
        "Цена: 7,50–12 €",
        "Организатор: Клуб Пример",
        "Сайт на организатора: https://example.test/maski?a=1&b=2",
        "Децата правят маски.\nНосете ножици.",
      ]) {
        expect(body).toContain(line);
      }
    }
  });

  test("has the link as a button and as text", () => {
    const { text, html } = reviewEmail(EVENT, LINK);

    expect(text.split("\n")).toContain(LINK);
    expect(links(html)).toEqual([
      ["Прегледайте и решете", LINK],
      [LINK, LINK],
    ]);
  });

  test("names what isn't known as not stated", () => {
    const { text, html } = reviewEmail(UNKNOWN, LINK);

    for (const body of [text, shown(html)]) {
      for (const line of [
        "Място: не е посочено",
        "Адрес: не е посочен",
        "Район: не е посочен",
        "Възраст: не е посочена",
        "Цена: не е посочена",
        "Организатор: не е посочен",
        "Сайт на организатора: не е посочен",
        "Описание: не е посочено",
      ]) {
        expect(body).toContain(line);
      }
      expect(body).not.toMatch(/null|undefined/);
    }
  });

  test("leaves out the sender's address, even if it comes with the event", () => {
    const sent = { ...EVENT, contactEmail: "sender@example.test" };
    const { subject, text, html } = reviewEmail(sent, LINK);

    expect(subject + text + html).not.toContain("sender@");
  });

  test("a free event is free", () => {
    const free = { ...EVENT, priceMin: 0, priceMax: 0 };

    expect(reviewEmail(free, LINK).text).toContain("Цена: Безплатно");
  });
});

describe("the emails about a quiet source", () => {
  // Half past midnight on 20 December in Sofia.
  const since = "2026-12-19T22:30:00Z";

  test("Scheduled collection never started: names source, time and what to do", () => {
    const { subject, text, html } = aboutSource(
      "quiet",
      "sofia-puppet-theatre",
      since,
    );

    expect(subject).toBe(
      "Събитията от Столичен куклен театър не се обновяват",
    );
    for (const body of [text, shown(html)]) {
      expect(body).toContain("Неделя, 20 декември 2026 г., 00:30");
      expect(body).toContain("Actions > Collect events");
      expect(body).toContain("„A source is quiet“ в docs/deployment.md");
    }
  });

  test("Events leave the list: says so", () => {
    const { subject, text } = aboutSource(
      "hidden",
      "sofia-puppet-theatre",
      since,
    );

    expect(subject).toBe(
      "Събитията от Столичен куклен театър вече не са в списъка",
    );
    expect(text).toContain("Неделя, 20 декември 2026 г., 00:30");
    expect(text).toContain("Actions > Collect events");
  });

  test("a source that was switched on and never collected says that", () => {
    const { text } = aboutSource("quiet", "sample-source", null);

    expect(text).toContain("Още няма успешно събиране от sample-source.");
    expect(text).toContain("Actions > Collect events");
  });

  test.each(SOURCES)("$name has a name that people know", ({ name }) => {
    expect(aboutSource("quiet", name, since).subject).not.toContain(name);
  });

  test("a source without a name in the texts is called as in the database", () => {
    expect(aboutSource("quiet", "sample-source", since).subject).toBe(
      "Събитията от sample-source не се обновяват",
    );
  });
});

describe("the email about a published event", () => {
  test("names the event, links to it, and says why it came and where to write", () => {
    const { subject, text, html } = approvedEmail(EVENT.title, EVENT_URL);

    expect(subject).toBe("Събитието ви е публикувано: Ателие за маски");
    for (const body of [text, shown(html)]) {
      expect(body).toContain(
        "Събитието „Ателие за маски“ вече е публично и родителите могат да го намерят.",
      );
      expect(body).toContain(EVENT_URL);
      expect(body).toContain("Получавате този имейл, защото");
      expect(body).toContain(CONTACT_EMAIL);
      expect(body).toContain(texts.siteName);
    }
    expect(links(html)).toEqual([
      ["Вижте събитието", EVENT_URL],
      [EVENT_URL, EVENT_URL],
    ]);
  });
});

describe("the email about a refused event", () => {
  test("gives the reason", () => {
    const reason = "Събитието е за възрастни.\nПотърсете друг сайт.";
    const { subject, text, html } = refusedEmail(EVENT.title, reason);

    expect(subject).toBe("Събитието ви не беше прието: Ателие за маски");
    for (const body of [text, shown(html)]) {
      expect(body).toContain("„Ателие за маски“");
      expect(body).toContain(`Причина: ${reason}`);
      expect(body).toContain("Получавате този имейл, защото");
      expect(body).toContain(CONTACT_EMAIL);
    }
  });

  test("without a reason it says only that the event wasn't accepted", () => {
    const { text, html } = refusedEmail(EVENT.title, null);

    for (const body of [text, shown(html)]) {
      expect(body).toContain("не можем да го публикуваме");
      expect(body).not.toMatch(/причина|null/i);
    }
  });
});

describe("page code in what people typed", () => {
  const BAD = 'Маски <b>&amp; "ножици"</b>\r\nBcc: x@example.test\u2028край';
  const ONE_LINE = 'Маски <b>&amp; "ножици"</b> Bcc: x@example.test край';

  test.each([
    ["to the admin", reviewEmail({ ...EVENT, title: BAD }, LINK)],
    ["about publishing", approvedEmail(BAD, EVENT_URL)],
    ["about refusing", refusedEmail(BAD, null)],
  ])("in the title %s it is text on one line", (_which, email) => {
    expect(email.subject.endsWith(`: ${ONE_LINE}`)).toBe(true);
    expect(email.text).toContain(ONE_LINE);
    expect(parse(email.html).querySelectorAll("b")).toEqual([]);
    expect(email.html).toContain(
      "Маски &lt;b&gt;&amp;amp; &quot;ножици&quot;&lt;/b&gt; Bcc:",
    );
  });

  test("in any other text it is text too", () => {
    const code = "<img src=x onerror=alert(1)>";
    const emails = [
      reviewEmail(
        {
          ...EVENT,
          description: code,
          venue: code,
          address: code,
          area: code,
          organiser: code,
          organiserUrl: `https://example.test/"${code}`,
        },
        LINK,
      ),
      refusedEmail(EVENT.title, code),
    ];

    for (const { html } of emails) {
      expect(parse(html).querySelectorAll("img")).toEqual([]);
      expect(shown(html)).not.toBe("");
      expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    }
  });

  test("a title can't turn the direction of the text around it", () => {
    const controls = "\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068\u2069";
    // The joiner in the emoji stays.
    const title = `Ден ${controls}на 👨‍👩‍👧`;
    const { subject, text, html } = approvedEmail(title, EVENT_URL);

    for (const part of [subject, text, html]) {
      expect(part).toContain("Ден на 👨‍👩‍👧");
      expect(part).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
    }
  });

  test("a line break can't add a detail that nobody gave", () => {
    const venue = "Парк\nЦена: Безплатно";

    expect(reviewEmail({ ...EVENT, venue }, LINK).text).toContain(
      "Място: Парк Цена: Безплатно\n",
    );
  });
});
