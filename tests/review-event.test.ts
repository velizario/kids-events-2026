import type { RequestListener } from "node:http";

import { type HTMLElement, parse } from "node-html-parser";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import {
  formatDay,
  reviewMistakes,
  reviewNotices,
  reviewTexts,
} from "../app/texts/bg";
import { sofiaDay } from "../app/domain/event-details";
import { reviewLink } from "../app/lib/review-link.server";
import { startApp } from "./app-server";
import type { ReviewRow } from "./stand-in-database";
import { SITE_KEY, startStandInEmailService } from "./stand-in-email-service";

// Runs the real app with a stand-in for the database and one for Resend.
let service: Awaited<ReturnType<typeof startStandInEmailService>>;
let app: Awaited<ReturnType<typeof startApp>>;

const ID = "5eed0000-0000-4000-8000-000000000001";
const OTHER_ID = "5eed0000-0000-4000-8000-000000000002";
const NOT_CACHED = "no-store";

const inDays = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const performance = (days: number) => ({
  starts_at: inDays(days),
  ends_at: null,
});

/** A sent event that waits, with a date that is over and two that aren't. */
const waiting = (changes: Partial<ReviewRow> = {}): ReviewRow => ({
  event_id: ID,
  title: "Ателие за маски",
  category: "workshop",
  description: "Децата правят маски.\nНосете ножици.",
  venue: "Работилница Пример",
  address: "ул. Примерна 1",
  area: "Красна поляна",
  age_min: 4,
  age_max: 7,
  price_min: 8,
  price_max: 12,
  organiser: "Клуб Пример",
  organiser_url: "https://example.test/maski",
  performances: [performance(-2), performance(30), performance(31)],
  last_performance: performance(31),
  checked_at: null,
  contact_email: "sender@example.test",
  decision: null,
  refusal_reason: null,
  is_over: false,
  is_published: false,
  ...changes,
});

/** The address in the email to the admin, on the app of this test. */
const linkOf = (id: string, siteKey = SITE_KEY) =>
  reviewLink({ siteKey, siteUrl: new URL(app.siteUrl).origin }, id);

async function read(response: Response) {
  return {
    status: response.status,
    cached: response.headers.get("cache-control"),
    location: response.headers.get("location"),
    page: parse(await response.text()),
  };
}

const open = async (address: string) =>
  read(await fetch(address, { redirect: "manual" }));

const post = async (
  address: string,
  fields: Record<string, string>,
  headers: Record<string, string> = {},
) =>
  read(
    await fetch(address, {
      method: "POST",
      body: new URLSearchParams(fields),
      redirect: "manual",
      headers,
    }),
  );

const main = (page: HTMLElement) => page.querySelector("main")!.text;
const buttons = (page: HTMLElement) =>
  page.querySelectorAll("button").map((button) => button.getAttribute("value"));
const focused = (page: HTMLElement) =>
  page.querySelectorAll("[autofocus]").map(({ id }) => id);
const reasonField = (page: HTMLElement) =>
  page.querySelector("textarea[name=reason]")!;
/** The texts that a screen reader reads with the field for the reason. */
const described = (page: HTMLElement) =>
  reasonField(page)
    .getAttribute("aria-describedby")!
    .split(" ")
    .map((id) => page.getElementById(id)!.text);
const calls = (name: string) =>
  app.database.calls.filter(({ path }) => path === `/rest/v1/rpc/${name}`);
const decision = () => app.database.reviews[0].decision;

/** The log entries of one kind, once there is one. */
async function logged(event: string) {
  const found = () =>
    app.logged.flatMap(
      (line) => new RegExp(`{"event":"${event}".*}`).exec(line)?.[0] ?? [],
    );
  await expect.poll(found, { timeout: 5_000 }).toHaveLength(1);
  return JSON.parse(found()[0]);
}

beforeAll(async () => {
  service = await startStandInEmailService();
});
afterAll(() => service?.stop());

describe("with email settings", () => {
  let link: string;

  beforeAll(async () => {
    app = await startApp({ emailSettings: service.settings });
    link = await linkOf(ID);
  }, 60_000);
  afterAll(() => app?.stop());

  beforeEach(() => {
    app.reset();
    service.requests.length = 0;
    service.accept();
    app.database.reviews.push(waiting());
  });

  describe("a change", () => {
    const published = () =>
      waiting({
        event_id: OTHER_ID,
        decision: "approved",
        is_published: true,
        venue: "Стара зала",
      });
    /** Puts a change that waits in the place of the sent event. */
    const addChange = (state: Partial<ReviewRow> = {}) => {
      const event = { ...published(), ...state };
      app.database.reviews.length = 0;
      app.database.reviews.push(waiting({ changes: event }), event);
      return event;
    };

    test("says so, with what differs and a link to the public page", async () => {
      addChange();
      const { page } = await open(link);
      expect(main(page)).toContain(reviewTexts.changeHeading);
      const list = page.querySelector("#changes")!;
      expect(list.querySelectorAll("dt").map(({ text }) => text)).toEqual([
        "Място",
      ]);
      expect(list.text).toContain("Стара зала");
      expect(list.text).toContain("Работилница Пример");
      expect(
        page.querySelector(`#review a[href="/events/${OTHER_ID}"]`),
      ).not.toBeNull();
      expect(buttons(page)).toEqual(["approved", "refused"]);
    });

    test("the drawing is the one that the public page has and keeps", async () => {
      const event = addChange();
      app.database.answerWithEvents([event]);
      const drawingAt = async (address: string) =>
        (await open(address)).page
          .querySelector("main img")
          ?.getAttribute("src");
      const drawing = await drawingAt(link);
      expect(drawing).toContain("workshop");
      expect(drawing).toBe(
        await drawingAt(new URL(`/events/${OTHER_ID}`, app.siteUrl).href),
      );

      // A new event with the ID of the change would have another.
      app.database.reviews.length = 0;
      app.database.reviews.push(waiting());
      expect(await drawingAt(link)).not.toBe(drawing);
    });

    test("without a difference, it says that", async () => {
      addChange({ venue: "Работилница Пример" });
      const { page } = await open(link);
      expect(main(page)).toContain(reviewTexts.nothingDiffers);
    });

    test("of a hidden event: says that it stays hidden", async () => {
      addChange({ is_published: false });
      const { page } = await open(link);
      expect(main(page)).toContain(reviewTexts.changeOfHidden);
      expect(page.querySelector(`a[href="/events/${OTHER_ID}"]`)).toBeNull();
    });

    test("approved: leads to the event's own address", async () => {
      addChange();
      const { location } = await post(link, { intent: "approved" });
      const { page } = await open(new URL(location!, app.siteUrl).href);
      expect(main(page)).toContain("промяната е приета");
      expect(
        page.querySelector(`#review a[href="/events/${OTHER_ID}"]`),
      ).not.toBeNull();
      expect(page.querySelector("#changes")).toBeNull();
      expect(buttons(page)).toEqual([]);
      expect(calls("decide_submission")).toHaveLength(1);
    });

    test("Withdrawn meanwhile: says so, and nothing can be decided", async () => {
      addChange();
      app.database.reviews[0].decision = "withdrawn";
      const { status, location } = await post(link, { intent: "approved" });
      expect(status).toBe(303);
      const { page } = await open(new URL(location!, app.siteUrl).href);
      expect(main(page)).toContain("промяната е оттеглена");
      expect(buttons(page)).toEqual([]);
      expect(service.requests).toEqual([]);
    });
  });

  test("Withdrawn event: says so, and nothing can be decided", async () => {
    app.database.reviews[0].decision = "withdrawn";
    const { page } = await open(link);
    expect(main(page)).toContain("събитието е оттеглено");
    expect(buttons(page)).toEqual([]);
  });

  afterEach(async () => {
    // Sending goes on after an answer, and must not reach into the next test.
    await expect
      .poll(() => app.database.emails.every(({ isSent }) => isSent))
      .toBe(true);
    const log = app.logged.join("\n");
    for (const secret of [
      new URL(link).searchParams.get("code")!,
      SITE_KEY,
      "sender@example.test",
      "Ателие за маски",
      "За възрастни",
    ]) {
      expect(log).not.toContain(secret);
    }
  });

  describe("the link from the email", () => {
    test("shows the event as its page will look, with all its dates", async () => {
      const { status, cached, page } = await open(link);

      expect(status).toBe(200);
      expect(cached).toBe(NOT_CACHED);
      const event = page.querySelector("article")!;
      expect(event.querySelector("h1")!.text).toBe("Ателие за маски");
      for (const text of [
        "4–7 г.",
        "Работилница Пример",
        "ул. Примерна 1",
        "Красна поляна",
        "8–12 €",
        "организатор: Клуб Пример",
        "Децата правят маски.\nНосете ножици.",
      ]) {
        expect(event.text).toContain(text);
      }
      const now = new Date().toISOString();
      expect(event.querySelectorAll("h3").map(({ text }) => text)).toEqual(
        [-2, 30, 31].map((days) => formatDay(sofiaDay(inDays(days)), now)),
      );
      expect(calls("submission_for_review")).toEqual([
        {
          path: "/rest/v1/rpc/submission_for_review",
          body: { site_key: SITE_KEY, wanted_id: ID },
        },
      ]);
    });

    test("Admin decides: all five days are in view", async () => {
      app.database.reviews[0].performances = [30, 31, 32, 33, 34].map(performance);
      const { page } = await open(link);

      const event = page.querySelector("article")!;
      expect(event.querySelectorAll("h3")).toHaveLength(5);
      expect(event.querySelector("details")).toBeNull();
    });

    test("shows the sender's email apart from the event, as not public", async () => {
      const { page } = await open(link);

      const box = page.getElementById("review")!;
      expect(box.text).toContain("sender@example.test");
      expect(box.text).toContain("няма да е публичен");
      expect(page.querySelector("article")!.text).not.toContain("sender@");
      expect(box.querySelector("a")!.getAttribute("href")).toBe(
        "mailto:sender@example.test",
      );
    });

    test("an odd email can't add anything to the message to it", async () => {
      app.database.reviews[0].contact_email = "a?cc=b&c=%41@example.test";
      const { page } = await open(link);

      expect(
        page.querySelector("#review a")!.getAttribute("href"),
      ).toBe("mailto:a%3Fcc%3Db%26c%3D%2541@example.test");
    });

    test("offers two choices, in forms of their own", async () => {
      const { page } = await open(link);

      expect(
        page
          .querySelectorAll("form")
          .map((form) => [form.getAttribute("method"), buttons(form)]),
      ).toEqual([
        ["post", ["approved"]],
        ["post", ["refused"]],
      ]);
      // „Откажете“ alone would mean "Cancel".
      expect(page.querySelectorAll("button").map(({ text }) => text)).toEqual([
        "Публикувайте събитието",
        "Откажете събитието",
      ]);
      expect(
        page.querySelectorAll("form")[0].querySelector("[name=reason]"),
      ).toBeNull();
      expect(page.querySelector(`label[for=${reasonField(page).id}]`)!.text)
        .toBe("Причина (по избор)");
      expect(described(page).join()).toContain("До 500 знака");
      expect(main(page)).toContain("Ако напишете причина, тя ще е в него.");
      expect(focused(page)).toEqual([]);
    });

    test("its links tell other sites nothing, and none holds the code", async () => {
      const { page } = await open(link);
      const links = page.querySelectorAll("a[href^=http]");

      expect(links).toHaveLength(2);
      for (const outside of links) {
        expect(outside.getAttribute("target")).toBe("_blank");
        expect(outside.getAttribute("rel")).toBe("noreferrer");
      }
      const { code } = Object.fromEntries(new URL(link).searchParams);
      for (const { attributes } of page.querySelectorAll("a, img, script")) {
        expect(JSON.stringify(attributes)).not.toContain(code);
      }
    });

    test("a program that opens it any number of times changes nothing", async () => {
      for (let time = 0; time < 3; time++) {
        expect((await open(link)).status).toBe(200);
        await fetch(link, { method: "HEAD" });
      }

      expect(decision()).toBeNull();
      expect(calls("decide_submission")).toEqual([]);
      expect(service.requests).toEqual([]);
      expect(buttons((await open(link)).page)).toEqual(["approved", "refused"]);
    });

    test("page code in a text is shown as text", async () => {
      app.database.reviews[0].title = "</script><script>window.ran=1</script>";
      const { page } = await open(link);

      expect(page.querySelector("h1")!.text).toBe(
        "</script><script>window.ran=1</script>",
      );
      expect(
        page
          .querySelectorAll("script")
          .filter(({ innerHTML }) => innerHTML.startsWith("window.ran")),
      ).toEqual([]);
    });
  });

  describe("without the link", () => {
    const unknown = async () =>
      main((await open(`${app.siteUrl}events/${OTHER_ID}`)).page);

    /** Changes the last character that isn't also part of the padding. */
    const changed = (address: string) =>
      address.slice(0, -2) +
      (address.at(-2) === "A" ? "B" : "A") +
      address.at(-1);

    test.each([
      ["no code", async () => link.split("?")[0]],
      ["an empty code", async () => `${link.split("?")[0]}?code=`],
      ["a changed code", async () => changed(link)],
      ["a code that isn't one", async () => `${link.split("?")[0]}?code=%00é`],
      [
        "the code of another event",
        async () => link.replace(/code=.*/, (await linkOf(OTHER_ID)).split("?")[1]),
      ],
      [
        "a code made with another key",
        () => linkOf(ID, "another-made-up-key-0123456789012"),
      ],
      ["an ID in capitals", () => linkOf(ID.toUpperCase())],
      ["an ID that isn't one", () => linkOf("x")],
    ])("%s is the same as an unknown event", async (_what, makeAddress) => {
      const text = await unknown();
      app.database.calls.length = 0;
      const address = await makeAddress();

      for (const answer of [
        await open(address),
        await post(address, { intent: "approved" }),
        await post(address, { intent: "refused", reason: "x" }),
        await post(address, { intent: "x" }),
      ]) {
        expect(answer.status).toBe(404);
        expect(answer.cached).toBe(NOT_CACHED);
        expect(main(answer.page)).toBe(text);
      }
      const forScripts = await fetch(address.replace(/(\?|$)/, ".data$1"));
      expect(forScripts.status).toBe(404);
      expect(forScripts.headers.get("cache-control")).toBe(NOT_CACHED);
      expect(await forScripts.text()).not.toContain("Ателие");
      expect(app.database.calls).toEqual([]);
      expect(decision()).toBeNull();
    });

    test("the link of a deleted event", async () => {
      app.database.reviews.length = 0;

      for (const answer of [
        await open(link),
        await post(link, { intent: "approved" }),
      ]) {
        expect(answer.status).toBe(404);
        expect(answer.cached).toBe(NOT_CACHED);
        expect(main(answer.page)).toBe(await unknown());
      }
      expect(service.requests).toEqual([]);
    });

    test("no answer lets the browser pass on the code as Referer", async () => {
      const wrong = link.split("?")[0];
      const fails: RequestListener = (_, response) => {
        response.statusCode = 500;
        response.end();
      };
      const statuses: number[] = [];
      const ask = async (address: string, options: RequestInit = {}) => {
        const { status, headers } = await fetch(address, {
          redirect: "manual",
          ...options,
        });
        statuses.push(status);
        // Not `no-referrer`: the buttons would send `Origin: null`.
        expect(headers.get("referrer-policy"), `${status}`).toBe(
          "strict-origin",
        );
        expect(headers.get("x-robots-tag")).toBe("noindex, nofollow");
      };
      const press = (intent: string) => ({
        method: "POST",
        body: new URLSearchParams({ intent }),
      });
      const forScripts = (address: string) =>
        address.replace(/(\?|$)/, ".data$1");

      for (const form of [(address: string) => address, forScripts]) {
        await ask(form(link));
        await ask(form(wrong));
        await ask(form(link), press("x"));
        app.database.answerWith(fails);
        await ask(form(link));
        app.database.answerWithRows([]);
      }
      // The router doesn't tell capitals apart.
      await ask(link.replace("review-event", "Review-Event"));
      // And it reads an address that is written with codes.
      await ask(link.replace("review-event", "%72eview-event"));
      await ask(link, press("approved"));
      await ask(forScripts(link), press("approved"));

      expect(statuses).toEqual([
        ...[200, 404, 400, 503],
        ...[200, 404, 400, 503],
        ...[200, 200, 303, 202],
      ]);
    });

    test("another site can't press the buttons", async () => {
      const { status } = await post(
        link,
        { intent: "approved" },
        { Origin: "https://example.test" },
      );

      expect(status).toBe(400);
      expect(app.database.calls).toEqual([]);
      expect(decision()).toBeNull();
    });
  });

  describe("deciding", () => {
    test("publishing leads back to the link, which shows it", async () => {
      const answer = await post(link, { intent: "approved" });

      expect(answer.status).toBe(303);
      expect(answer.cached).toBe(NOT_CACHED);
      expect(new URL(answer.location!, link).href).toBe(link);
      expect(calls("decide_submission").map(({ body }) => body)).toEqual([
        { site_key: SITE_KEY, wanted_id: ID, verdict: "approved", reason: "" },
      ]);

      const { status, cached, page } = await open(link);
      expect(status).toBe(200);
      expect(cached).toBe(NOT_CACHED);
      expect(page.getElementById("decision")!.text).toBe(
        "Вече е решено: събитието е публикувано.",
      );
      expect(focused(page)).toEqual(["decision"]);
      expect(buttons(page)).toEqual([]);
      const toEvent = page.querySelector(`a[href='/events/${ID}']`)!;
      expect(toEvent.text).toBe("Вижте страницата на събитието");
      expect((await open(`${app.siteUrl}events/${ID}`)).status).toBe(200);
    });

    test("an event that was hidden later isn't called public, and has no link", async () => {
      await post(link, { intent: "approved" });
      app.database.reviews[0].is_published = false;

      const { status, page } = await open(link);

      expect(status).toBe(200);
      expect(page.getElementById("decision")!.text).toBe(
        "Вече е решено: събитието е одобрено, но сега не е публично.",
      );
      expect(focused(page)).toEqual(["decision"]);
      expect(page.querySelector("a[href^='/events/']")).toBeNull();
      expect(buttons(page)).toEqual([]);
    });

    test("the sender of a published event gets one email with its page", async () => {
      await post(link, { intent: "approved" });

      await expect.poll(() => app.database.emails[0].isSent).toBe(true);
      expect(service.requests).toHaveLength(1);
      expect(service.requests[0].email).toMatchObject({
        to: ["sender@example.test"],
        subject: "Събитието ви е публикувано: Ателие за маски",
      });
      expect(service.requests[0].email.text).toContain(`/events/${ID}`);
      expect(JSON.stringify(service.requests)).not.toContain("code=");
    });

    test("publishing never sends a reason along", async () => {
      await post(link, { intent: "approved", reason: "За възрастни" });

      expect(calls("decide_submission")[0].body.reason).toBe("");
    });

    test("refusing keeps the reason for the sender, and nothing is public", async () => {
      const answer = await post(link, {
        intent: "refused",
        reason: "  За възрастни.\r\nСъжаляваме. ",
      });

      expect(answer.status).toBe(303);
      expect(calls("decide_submission").map(({ body }) => body)).toEqual([
        {
          site_key: SITE_KEY,
          wanted_id: ID,
          verdict: "refused",
          reason: "За възрастни.\nСъжаляваме.",
        },
      ]);
      const { page } = await open(link);
      expect(page.getElementById("decision")!.text).toBe(
        "Вече е решено: събитието е отказано.",
      );
      expect(page.getElementById("review")!.text).toContain(
        "Причина: За възрастни.\nСъжаляваме.",
      );
      expect(buttons(page)).toEqual([]);
      expect(page.querySelector("a[href^='/events/']")).toBeNull();
      expect((await open(`${app.siteUrl}events/${ID}`)).status).toBe(404);

      await expect.poll(() => app.database.emails[0].isSent).toBe(true);
      expect(service.requests).toHaveLength(1);
      expect(service.requests[0].email.text).toContain(
        "Причина: За възрастни.\nСъжаляваме.",
      );
    });

    test("refusing without a reason says so", async () => {
      await post(link, { intent: "refused", reason: " " });

      expect(calls("decide_submission")[0].body.reason).toBe("");
      expect(main((await open(link)).page)).toContain("Не е посочена причина.");
    });

    test.each([
      ["approved", "refused", "публикувано"],
      ["refused", "approved", "отказано"],
      ["approved", "approved", "публикувано"],
      ["refused", "refused", "отказано"],
    ])("%s, then %s: the first stands", async (first, second, text) => {
      await post(link, { intent: first });
      const again = await post(link, { intent: second, reason: "Друго" });

      expect(again.status).toBe(303);
      expect(new URL(again.location!, link).href).toBe(link);
      const { page } = await open(link);
      expect(page.getElementById("decision")!.text).toContain(text);
      expect(page.getElementById("review")!.text).toContain(
        "Първото решение остава",
      );
      expect(page.getElementById("review")!.text).not.toContain("Друго");
      await expect.poll(() => app.database.emails[0].isSent).toBe(true);
      expect(service.requests).toHaveLength(1);
    });

    test.each(["", "x", "Approved", "toString"])(
      "the unknown intent %j changes nothing",
      async (intent) => {
        const { status, cached } = await post(link, { intent, reason: "x" });

        expect(status).toBe(400);
        expect(cached).toBe(NOT_CACHED);
        expect(app.database.calls).toEqual([]);
      },
    );

    test("a request without a form changes nothing either", async () => {
      const response = await fetch(link, { method: "POST" });

      expect(response.status).toBe(400);
      expect(app.database.calls).toEqual([]);
    });
  });

  describe("a reason that can't be stored", () => {
    test.each([
      ["501 characters", "ж".repeat(501), "tooLong"],
      ["U+0000", "За възрастни\0", "unreadable"],
    ] as const)(
      "%s: nothing is decided, and the text stays",
      async (_what, reason, mistake) => {
        const { status, cached, page } = await post(link, {
          intent: "refused",
          reason,
        });

        expect(status).toBe(422);
        expect(cached).toBe(NOT_CACHED);
        expect(calls("decide_submission")).toEqual([]);
        expect(described(page)).toContain(reviewMistakes[mistake]);
        expect(reasonField(page).getAttribute("aria-invalid")).toBe("true");
        // HTML has no way to write U+0000.
        expect(reasonField(page).text.length).toBeGreaterThanOrEqual(12);
        if (mistake === "tooLong") {
          expect(reasonField(page).text).toBe(reason);
        }
        expect(focused(page)).toEqual([reasonField(page).id]);
        expect(page.querySelector("h1")!.text).toBe("Ателие за маски");
        expect(buttons(page)).toEqual(["approved", "refused"]);
      },
    );

    test("500 characters are accepted", async () => {
      const reason = "ж".repeat(500);

      expect((await post(link, { intent: "refused", reason })).status).toBe(303);
      expect(app.database.reviews[0].refusal_reason).toBe(reason);
    });

    test("far too much is refused without reading all of it", async () => {
      const { status, page } = await post(link, {
        intent: "refused",
        reason: "x".repeat(64 * 1024),
      });

      expect(status).toBe(422);
      expect(described(page)).toContain(reviewMistakes.tooLong);
      expect(calls("decide_submission")).toEqual([]);
    });
  });

  describe("an event that is over", () => {
    beforeEach(() => {
      const [review] = app.database.reviews;
      review.is_over = true;
      review.performances = [performance(-2)];
    });

    test("can only be refused, and the page says why", async () => {
      const { status, page } = await open(link);

      expect(status).toBe(200);
      expect(page.querySelector("#review h2")!.text).toBe(
        "Събитието вече е минало",
      );
      expect(main(page)).toContain(reviewNotices.over);
      expect(buttons(page)).toEqual(["refused"]);
      expect((await post(link, { intent: "refused" })).status).toBe(303);
    });

    test("a request to publish it is refused", async () => {
      const { status, cached, page } = await post(link, { intent: "approved" });

      expect(status).toBe(409);
      expect(cached).toBe(NOT_CACHED);
      expect(decision()).toBeNull();
      expect(page.getElementById("notice")!.text).toBe(reviewNotices.over);
      expect(focused(page)).toEqual(["notice"]);
      // Trying again wouldn't help.
      expect(page.querySelector("title")!.text).toMatch(/^Преглед на /);
      expect(buttons(page)).toEqual(["refused"]);
      expect(service.requests).toEqual([]);
    });
  });

  describe("when the database fails", () => {
    const refuse = () => post(link, { intent: "refused", reason: "За възрастни" });

    /** Answers only decisions this way; the event can still be read. */
    const answerDecisionWith = (
      status: number,
      answer: (asked: string) => string,
    ) =>
      app.database.answerWith((_request, response) => {
        const { path, body } = app.database.calls.at(-1)!;
        const isDeciding = path.endsWith("decide_submission");
        response.statusCode = isDeciding ? status : 200;
        response.setHeader("Content-Type", "application/json");
        response.end(
          isDeciding ? answer(JSON.stringify(body)) : JSON.stringify(waiting()),
        );
      });

    /** The page asks to try again, with the reason still in its field. */
    function expectAnotherTry({ status, cached, page }: Awaited<ReturnType<typeof refuse>>) {
      expect(status).toBe(503);
      expect(cached).toBe(NOT_CACHED);
      expect(page.getElementById("notice")!.text).toBe(
        reviewNotices.notConfirmed,
      );
      expect(page.querySelector("title")!.text).toMatch(/^Опитайте отново: /);
      expect(focused(page)).toEqual(["notice"]);
      expect(reasonField(page).text).toBe("За възрастни");
      expect(buttons(page)).toEqual(["approved", "refused"]);
    }

    test("it can't be reached", async () => {
      expectAnotherTry(await app.database.whileUnreachable(refuse));

      expect(decision()).toBeNull();
      expect(await logged("decision_failed")).toEqual({
        event: "decision_failed",
        requestId: expect.any(String),
      });
      expect(service.requests).toEqual([]);
    });

    test.each([
      ["never answers", () => {}],
      [
        "never finishes its answer",
        (_request, response) => {
          response.setHeader("Content-Type", "application/json");
          response.write('"deci');
        },
      ],
    ] satisfies [string, RequestListener][])(
      "it %s: 3 seconds are enough for the whole page",
      async (_what, listener) => {
        app.database.answerWith(listener);
        const start = Date.now();

        expectAnotherTry(await refuse());

        expect(Date.now() - start).toBeGreaterThan(2_500);
        expect(Date.now() - start).toBeLessThan(5_000);
        await logged("decision_failed");
      },
      15_000,
    );

    test("only the decision fails: the event is still there, and the log has the code alone", async () => {
      answerDecisionWith(400, (asked) =>
        JSON.stringify({
          code: "22023",
          message: asked,
          details: asked,
          hint: asked,
        }),
      );

      const answer = await post(
        link,
        { intent: "refused", reason: "За възрастни" },
        { "cf-ray": "test-ray-1" },
      );

      expectAnotherTry(answer);
      expect(answer.page.querySelector("h1")!.text).toBe("Ателие за маски");
      expect(await logged("decision_failed")).toEqual({
        event: "decision_failed",
        requestId: "test-ray-1",
        code: "22023",
      });
    });

    test.each(["null", '"stored"', '["decided"]', "<p>"])(
      "an answer that isn't expected is a failure: %s",
      async (body) => {
        answerDecisionWith(200, () => body);

        const { status } = await post(link, { intent: "approved" });

        expect(status).toBe(503);
        await logged("decision_failed");
        expect(service.requests).toEqual([]);
      },
    );

    test("the event can't be loaded: the error page", async () => {
      const { status, cached, page } = await app.database.whileUnreachable(() =>
        open(link),
      );

      expect(status).toBe(503);
      expect(cached).toBe(NOT_CACHED);
      expect(main(page)).toContain("Нещо се обърка");
      expect(await logged("review_not_loaded")).toEqual({
        event: "review_not_loaded",
        requestId: expect.any(String),
      });
    });
  });

  test("from the form to the sender's email", async () => {
    app.database.reviews.length = 0;
    await post(`${app.siteUrl}submit-event`, {
      intent: "send",
      title: "Ателие за маски",
      category: "workshop",
      description: "Децата правят маски.",
      day: sofiaDay(inDays(30)),
      start: "11:00",
      venue: "Работилница Пример",
      address: "ул. Примерна 1",
      ageMin: "4",
      organiser: "Клуб Пример",
      contactEmail: "sender@example.test",
    });
    await expect.poll(() => service.requests).toHaveLength(1);
    const [address] = /https:\S+code=[\w-]+/.exec(
      service.requests[0].email.text,
    )!;
    const { pathname, search } = new URL(address);
    const here = new URL(pathname + search, app.siteUrl).href;

    expect(main((await open(here)).page)).toContain("sender@example.test");
    await post(here, { intent: "approved" });

    await expect.poll(() => service.requests).toHaveLength(2);
    expect(service.requests[1].email.to).toEqual(["sender@example.test"]);
  });
});

test("on a site without email settings no link opens anything", async () => {
  app = await startApp({
    emailSettings: { ...service.settings, ADMIN_EMAIL: "" },
  });
  try {
    app.database.reviews.push(waiting());
    const link = await linkOf(ID);

    for (const { status, cached } of [
      await open(link),
      await post(link, { intent: "approved" }),
    ]) {
      expect(status).toBe(404);
      expect(cached).toBe(NOT_CACHED);
    }
    expect(app.database.calls).toEqual([]);
    // Anyone can open it, so it must not fill the log.
    expect(app.logged.join("\n")).not.toContain("email_settings_wrong");
  } finally {
    await app.stop();
  }
}, 60_000);
