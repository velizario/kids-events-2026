import { type Email, oneLine, toEmail } from "../domain/email";
import { sofiaDay } from "../domain/event-details";
import type { ReportKind } from "../domain/report";
import type { EventPreview } from "../domain/submission-preview";
import {
  categoryNames,
  fieldLabels,
  formatAges,
  formatDay,
  formatOrganiser,
  formatPrice,
  formatTime,
  texts,
} from "./bg";
import { eventChanges, formatDates } from "./event-changes-bg";
import { CONTACT_EMAIL } from "./privacy-bg";
import { reportTexts } from "./report-bg";

// An email is tried again with the same key, and the email service refuses it
// if anything in it has changed. So nothing here depends on the current time.

/** What a change changes: the public version and the address of its page. */
type Changed = { event: EventPreview; url: string };

/**
 * Tells the admin about an event, or a change of one, that waits. `link` leads
 * to the decision.
 */
export function reviewEmail(
  event: EventPreview,
  link: string,
  changed: Changed | null = null,
): Email {
  const [subject, intro] = changed
    ? [
        "Промяна за преглед",
        `Организатор иска да промени събитие в „${texts.siteName}“. На страницата остават старите данни, докато не одобрите новите.`,
      ]
    : [
        "Ново събитие за преглед",
        `Някой изпрати събитие в „${texts.siteName}“. То няма да е публично, докато не го одобрите.`,
      ];
  return toEmail(`${subject}: ${event.title}`, [
    intro,
    { label: "Прегледайте и решете", url: link },
    "Връзката само показва събитието, а решавате с бутон на страницата. Не препращайте този имейл: с връзката всеки може да реши вместо вас.",
    ...(changed
      ? [{ label: "Вижте страницата сега", url: changed.url }]
      : []),
    "Всичко по-долу е написано от човека, който изпрати събитието. Внимавайте, ако там има други връзки.",
    ...(changed ? [differences(changed.event, event)] : []),
    detailsOf(event),
    event.description === null
      ? capitalised(texts.descriptionNotStated)
      : `${fieldLabels.description}:\n${event.description}`,
  ]);
}

function differences(before: EventPreview, after: EventPreview): string {
  const changes = eventChanges(before, after).map((change) => {
    if (change.detail === "description") return `${change.label}: променено`;
    const inOneLine = (text: string) =>
      oneLine(change.detail === "dates" ? text.replaceAll("\n", "; ") : text);
    return `${change.label}: беше „${inOneLine(change.before)}“, ще стане „${inOneLine(change.after)}“`;
  });
  return changes.length === 0
    ? "Няма разлика между старите и новите данни."
    : ["Какво се променя:", ...changes].join("\n");
}

/**
 * Tells the sender that the event is public at `url`. For a change, `url` is
 * where they see their event: it can be hidden from the public.
 */
export function approvedEmail(
  title: string,
  url: string,
  isChange = false,
): Email {
  if (isChange) {
    return toEmail(`Промяната е приета: ${title}`, [
      "Здравейте!",
      `Приехме промяната на „${oneLine(title)}“. Новите данни замениха старите.`,
      { label: "Вижте го в „Моите събития“", url },
      ...ending,
    ]);
  }
  return toEmail(`Събитието ви е публикувано: ${title}`, [
    "Здравейте!",
    `Благодарим ви! Събитието „${oneLine(title)}“ вече е публично и родителите могат да го намерят.`,
    { label: "Вижте събитието", url },
    ...ending,
  ]);
}

/** Tells the sender that it was refused, and why if that is known. */
export function refusedEmail(
  title: string,
  reason: string | null,
  isChange = false,
): Email {
  const [subject, result] = isChange
    ? [
        "Промяната не беше приета",
        `За съжаление не можем да приемем промяната на „${oneLine(title)}“. Остават старите данни.`,
      ]
    : [
        "Събитието ви не беше прието",
        `Благодарим ви, че ни изпратихте „${oneLine(title)}“. За съжаление не можем да го публикуваме.`,
      ];
  return toEmail(`${subject}: ${title}`, [
    "Здравейте!",
    result,
    ...(reason === null ? [] : [`Причина: ${reason}`]),
    ...ending,
  ]);
}

/**
 * Tells the admin what a visitor says is wrong. `adminUrl` is null on a site
 * without the admin's pages.
 */
export function reportEmail(
  { title, problem, message, organiserUrl }: {
    title: string;
    problem: ReportKind;
    message: string | null;
    organiserUrl: string | null;
  },
  { eventUrl, adminUrl }: { eventUrl: string; adminUrl: string | null },
): Email {
  return toEmail(`Съобщение за грешка: ${title}`, [
    `Някой съобщи, че в „${oneLine(title)}“ има грешка. Събитието остава публично, докато не направите нещо.`,
    `Какво не е вярно: ${reportTexts.kinds[problem]}`,
    message === null
      ? "Няма текст."
      : `Написано от посетителя. Внимавайте, ако там има връзки:\n${message}`,
    { label: "Вижте събитието", url: eventUrl },
    ...(organiserUrl === null
      ? []
      : [{ label: "Проверете при организатора", url: organiserUrl }]),
    ...(adminUrl === null
      ? []
      : [{ label: "Скрийте събитието, ако е нужно", url: adminUrl }]),
    texts.siteName,
  ]);
}

/** `hidden`: its events have left the list. */
export type SourceAlertKind = "quiet" | "hidden";

/** Sources as the admin knows them; the others go by their name in the database. */
const sourceNames: Record<string, string> = {
  "sofia-puppet-theatre": "Столичен куклен театър",
  "sofia-opera": "Софийска опера и балет",
  "sofia-theatre": "Театър „София“",
};

export function formatSource(name: string): string {
  return sourceNames[name] ?? name;
}

/**
 * Tells the admin that a source was last collected at `lastSuccess`, which is
 * null if it never was, and that its events are getting old or have left the
 * list.
 */
export function aboutSource(
  kind: SourceAlertKind,
  source: string,
  lastSuccess: string | null,
): Email {
  const name = formatSource(source);
  const last =
    lastSuccess === null
      ? `Още няма успешно събиране от ${name}.`
      : `Последното успешно събиране от ${name} беше: ${formatDay(sofiaDay(lastSuccess), null)}, ${formatTime(lastSuccess)}.`;
  const [subject, effect] =
    kind === "hidden"
      ? [
          `Събитията от ${name} вече не са в списъка`,
          "Минаха повече от 10 дни, затова събитията от този източник вече не се показват в списъка. Страниците им остават, с предупреждение. Щом събирането проработи, те се връщат сами.",
        ]
      : [
          `Събитията от ${name} не се обновяват`,
          "След 3 дни без проверка събитията от този източник получават предупреждение, а след 10 дни излизат от списъка.",
        ];
  return toEmail(subject, [
    last,
    effect,
    "Какво да направите: отворете хранилището в GitHub, после Actions > Collect events, и вижте последното изпълнение. Ако е с грешка, прочетете я. Ако няма скорошно изпълнение, пуснете го с Run workflow.",
    "Стъпките са описани в „A source is quiet“ в docs/deployment.md.",
    texts.siteName,
  ]);
}

const ending = [
  `Получавате този имейл, защото събитието беше изпратено с вашия адрес. Ако имате въпрос или не сте го изпратили вие, пишете ни на ${CONTACT_EMAIL}.`,
  texts.siteName,
];

function detailsOf(event: EventPreview): string {
  return [
    `${fieldLabels.title}: ${oneLine(event.title)}`,
    `${fieldLabels.category}: ${categoryNames[event.category]}`,
    `${fieldLabels.dates}:`,
    ...formatDates(event.performances),
    detail(fieldLabels.venue, event.venue, texts.venueNotStated),
    detail(fieldLabels.address, event.address, texts.addressNotStated),
    detail(fieldLabels.area, event.area, texts.areaNotStated),
    detail(
      "Възраст",
      event.ageMin === null && event.ageMax === null
        ? null
        : formatAges(event.ageMin, event.ageMax),
      texts.agesNotStated,
    ),
    detail(
      "Цена",
      event.priceMin === null
        ? null
        : formatPrice(event.priceMin, event.priceMax),
      texts.priceNotStated,
    ),
    capitalised(
      formatOrganiser(event.organiser && oneLine(event.organiser)),
    ),
    detail(
      fieldLabels.organiserUrl,
      event.organiserUrl,
      "сайт на организатора: не е посочен",
    ),
  ].join("\n");
}

function detail(label: string, value: string | null, notStated: string) {
  return value === null
    ? capitalised(notStated)
    : `${label}: ${oneLine(value)}`;
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
