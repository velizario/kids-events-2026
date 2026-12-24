import { type Email, oneLine, toEmail } from "../domain/email";
import type { EventPerformance } from "../domain/event-card";
import { groupPerformancesByDay } from "../domain/event-details";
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
import { CONTACT_EMAIL } from "./privacy-bg";

// An email is tried again with the same key, and the email service refuses it
// if anything in it has changed. So nothing here depends on the current time.

/** Tells the admin about an event that waits. `link` leads to the decision. */
export function reviewEmail(event: EventPreview, link: string): Email {
  return toEmail(`Ново събитие за преглед: ${event.title}`, [
    `Някой изпрати събитие в „${texts.siteName}“. То няма да е публично, докато не го одобрите.`,
    { label: "Прегледайте и решете", url: link },
    "Връзката само показва събитието, а решавате с бутон на страницата. Не препращайте този имейл: с връзката всеки може да реши вместо вас.",
    "Всичко по-долу е написано от човека, който изпрати събитието. Внимавайте, ако там има други връзки.",
    detailsOf(event),
    event.description === null
      ? capitalised(texts.descriptionNotStated)
      : `${fieldLabels.description}:\n${event.description}`,
  ]);
}

/** Tells the sender that the event is public at `eventUrl`. */
export function approvedEmail(title: string, eventUrl: string): Email {
  return toEmail(`Събитието ви е публикувано: ${title}`, [
    "Здравейте!",
    `Благодарим ви! Събитието „${oneLine(title)}“ вече е публично и родителите могат да го намерят.`,
    { label: "Вижте събитието", url: eventUrl },
    ...ending,
  ]);
}

/** Tells the sender that the event was refused, and why if that is known. */
export function refusedEmail(title: string, reason: string | null): Email {
  return toEmail(`Събитието ви не беше прието: ${title}`, [
    "Здравейте!",
    `Благодарим ви, че ни изпратихте „${oneLine(title)}“. За съжаление не можем да го публикуваме.`,
    ...(reason === null ? [] : [`Причина: ${reason}`]),
    ...ending,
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
    ...groupPerformancesByDay(event.performances).map(
      ({ day, performances }) =>
        `${formatDay(day, null)}, ${performances.map(formatTimes).join(", ")}`,
    ),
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

function formatTimes({ startsAt, endsAt }: EventPerformance): string {
  const start = formatTime(startsAt);
  return endsAt === null ? start : `${start}–${formatTime(endsAt)}`;
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
