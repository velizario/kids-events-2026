import { type HTMLElement, parse } from "node-html-parser";
import { afterAll, beforeAll, expect, test } from "vitest";

import { CONTACT_EMAIL, RESPONSIBLE_NAME } from "../app/texts/privacy-bg";
import { startApp } from "./app-server";

// What the server sends is what a visitor without scripts reads.
let app: Awaited<ReturnType<typeof startApp>>;
let status: number;
let page: HTMLElement;

async function openNotice() {
  const response = await fetch(new URL("/privacy", app.siteUrl));
  status = response.status;
  page = parse(await response.text());
}

beforeAll(async () => {
  app = await startApp();
  await openNotice();
}, 60_000);

afterAll(() => app?.stop());

/** The text below a heading. */
function under(heading: string): string {
  const found = page
    .querySelectorAll("main h2")
    .find(({ text }) => text === heading);
  expect(found, `the heading "${heading}"`).toBeDefined();
  return found!.nextElementSibling!.text;
}

/** Where the links with this text lead. */
const linksTo = (text: string) =>
  page
    .querySelectorAll("main a")
    .filter((link) => link.text === text)
    .map((link) => link.getAttribute("href"));

test("the name and the email address of the responsible person are there", () => {
  expect(RESPONSIBLE_NAME).toMatch(/^\S+ \S+/);
  expect(CONTACT_EMAIL).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
});

test("anyone can read the notice, with the date of its last change", () => {
  expect(status).toBe(200);
  expect(page.querySelector("title")!.text).toBe(
    "Лични данни | Детски събития в София",
  );
  expect(page.querySelectorAll("h1").map(({ text }) => text)).toEqual([
    "Лични данни",
  ]);
  expect(page.querySelector("main")!.text).toContain(
    "Последна промяна: 24 декември 2026 г.",
  );
  expect(page.querySelectorAll("main h2").map(({ text }) => text)).toEqual([
    "Кой отговаря за данните ви",
    "Когато изпратите събитие",
    "Когато съобщите за грешка",
    "Какво става публично",
    "На какво основание",
    "Докога",
    "Когато разглеждате сайта",
    "Кой обработва данните вместо нас",
    "Вашите права",
  ]);
  expect(linksTo("Към началото")).toEqual(["/"]);
  expect(app.database.calls).toEqual([]);
});

test("a sender learns what happens to their email", () => {
  const sending = under("Когато изпратите събитие");
  expect(sending).toContain(
    "Пазим имейла ви, часа на изпращане и код, изчислен от всичко изпратено, включително имейла.",
  );
  expect(sending).toContain(
    "Използваме имейла само за да проверим събитието, да се свържем с вас за него, да ви съобщим резултата и да разпознаем, ако е изпратено два пъти.",
  );
  expect(sending).toContain(
    "Пазим и какво сме решили, кога и причината, ако има такава. Причината за отказ не публикуваме, а изпращаме само на вас.",
  );
  expect(sending).toContain(
    "Часът и кодът ни помагат да спираме спама и повторенията.",
  );
  expect(sending).toContain(
    "Не публикуваме нито имейла, нито часа, нито кода.",
  );
  expect(sending).toContain("Без имейл не можем да приемем събитието.");
  expect(under("Какво става публично")).toContain(
    "включително името на организатора",
  );
  const basis = under("На какво основание");
  expect(basis).toContain("законен интерес да проверяваме събитията");
  expect(basis).toContain("да ви съобщаваме резултата");
  expect(basis).toContain("и да пазим сайта от спам (чл. 6, пар. 1, буква „е“");
  const until = under("Докога");
  expect(until).toContain(
    "Изтриваме имейла ви, часа и кода до 31 дни след последната дата на събитието.",
  );
  expect(until).toContain(
    "Ако събитието не е публикувано дотогава, изтриваме и него.",
  );
  expect(until).toContain(
    "Ако си пишем с вас, писмата са в Gmail на Google. Там получаваме и данните за новите събития. Изтриваме всичко това в същия срок.",
  );
  expect(until).toContain("В същия срок изтриваме и решението с причината.");
  const processors = under("Кой обработва данните вместо нас");
  expect(processors).toContain("Supabase пази базата данни във Франкфурт");
  expect(processors).toContain(
    "Google пази писмата ни с вас и данните за новите събития в Gmail.",
  );
  expect(processors).toContain(
    "Четирите фирми може да обработват данни и извън ЕС.",
  );
});

test("a sender learns who delivers the emails, what is in them and for how long", () => {
  const processors = under("Кой обработва данните вместо нас");
  expect(processors).toContain(
    "Resend доставя имейлите, които сайтът изпраща, и ги пази в САЩ до 30 дни.",
  );
  expect(processors).toContain(
    "В имейла до вас са имейл адресът ви, заглавието на събитието, резултатът и причината, ако има такава.",
  );
  expect(processors).toContain(
    "В имейла до нас са данните за събитието, но не и вашият имейл адрес.",
  );
  // They can outlive what the site itself keeps.
  expect(under("Докога")).toContain(
    "Копията при Resend се изтриват до 30 дни след изпращането на всеки имейл, затова може да останат и след този срок.",
  );
});

test("Visitor reads about a report: what is kept, who gets it and until when", () => {
  const report = under("Когато съобщите за грешка");
  for (const part of [
    "Пазим само какво сте избрали, текста и часа",
    "Не пазим кой го е изпратил",
    "чл. 6, пар. 1, буква „е“",
    "Изтриваме го, когато го обработим, и най-късно след 90 дни",
    "имейла за него в същия срок",
  ]) {
    expect(report).toContain(part);
  }
});

test("Parent reads about counting", () => {
  const browsing = under("Когато разглеждате сайта");
  expect(browsing).toContain(
    "Броим колко посещения, отваряния и преминавания към сайтове на организатори има на ден",
  );
  expect(browsing).toContain("Не можем да ви разпознаем по тези числа.");
});

test("the responsible person and how to reach them are named", () => {
  const responsible = under("Кой отговаря за данните ви");
  expect(responsible).toContain(RESPONSIBLE_NAME);
  expect(responsible).toContain(CONTACT_EMAIL);
});

test("a sender can ask for deletion, and learns where to write or complain", () => {
  const rights = under("Вашите права");
  expect(rights).toContain("да видите, поправите или изтриете данните си");
  expect(rights).toContain("да ограничим използването им");
  expect(rights).toContain("да възразите");
  expect(rights).toContain(CONTACT_EMAIL);
  expect(rights).toContain("Комисията за защита на личните данни");

  const address = `mailto:${CONTACT_EMAIL}`;
  expect(linksTo(CONTACT_EMAIL)).toEqual([address, address]);
  expect(linksTo("www.cpdp.bg")).toEqual(["https://www.cpdp.bg"]);
});

test("a parent who only browses learns about technical data and cookies", () => {
  const browsing = under("Когато разглеждате сайта");
  expect(browsing).toContain("Cloudflare обработва технически данни");
  expect(browsing).toContain("IP адреса ви");
  expect(browsing).toContain("Не използваме бисквитки за проследяване");
  expect(browsing).toContain("Не събираме данни за деца.");
  expect(browsing).toContain(
    "Ако изберете възраст във филтрите, я използваме само за да покажем подходящи събития и не я пазим.",
  );
});

// The last test: it starts the site again, with accounts.
test("Organiser reads the notice: what an account keeps, and until when", async () => {
  const heading = "Ако си направите профил за организатор";
  expect(page.querySelector("main")!.text).not.toContain(heading);
  expect(page.querySelector("main")!.text).not.toContain("Ако спрем");

  await app.stop();
  app = await startApp({ hasAccounts: true });
  await openNotice();

  const account = under(heading);
  expect(account).toContain("Пазим имейла ви и кога сте влизали");
  expect(account).toContain("в дневник, който пазим до 31 дни");
  expect(account).toContain("чл. 6, пар. 1, буква „б“");
  expect(account).toContain("една необходима бисквитка");
  expect(account).toContain("до 30 дни след последното ви посещение");
  expect(account).toContain("Resend доставя кода");
  expect(account).toContain("Можете сами да изтриете профила си");
  expect(account).toContain("Публикуваните събития остават");
  expect(account).toContain("24 месеца");
  const blocked = under("Ако спрем събитията от вашия имейл");
  for (const part of [
    "имейла ви, деня и причината",
    "чл. 6, пар. 1, буква „е“",
    "най-много 12 месеца",
    "и ако изтриете профила си",
    "възразите",
  ]) {
    expect(blocked).toContain(part);
  }
  expect(under("Когато разглеждате сайта")).toContain(
    "Не използваме бисквитки за проследяване",
  );
}, 60_000);
