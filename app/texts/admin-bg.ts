import type { AdminEventState, AdminNotice } from "../domain/admin";
import { eventStates } from "./accounts-bg";
import { formatDay } from "./bg";
import { sofiaDay } from "../domain/event-details";

/**
 * What a blocked sender gets by email as the reason. The database keeps it with
 * the block, for events that they send later.
 */
export const BLOCK_REASON =
  "Спряхме приемането на събития от този имейл. Ако смятате, че е грешка, отговорете на това писмо.";

export const adminTexts = {
  title: "Управление на сайта",
  eventTitle: "Управление на събитие",
  notLoaded: "В момента не можем да покажем страницата.",
  reload: "Отворете страницата отново",
  backToMyEvents: "Към моите събития",
  backToAdmin: "Към управлението на сайта",

  waitingHeading: "Чакат решение",
  isChange: "Промяна на събитие",
  nothingWaits: "Няма събития, които чакат.",
  noReviewLink:
    "Сайтът няма настройки за имейли, затова решавате в Supabase.",

  reportsHeading: "Съобщения за грешки",
  noReports: "Няма съобщения.",
  reportsDetails:
    "Проверете при организатора. Ако данните са грешни, скрийте събитието. Съобщенията се изтриват сами след 90 дни.",
  closeReport: "Готово, премахнете съобщението",

  numbersHeading: "Колко се използва сайтът",
  numbersDetails:
    "Броим само общо за деня, без данни за посетителите. Числата са приблизителни.",
  lastWeek: "7 дни",
  lastMonth: "30 дни",
  visits: "Посещения",
  views: "Отваряния на списъка и на събития",
  clicks: "Преминавания към организатор",
  clicksPerVisits: "Преминавания на 100 посещения",

  findHeading: "Намерете събитие",
  findLabel: "Част от заглавието или адрес на страница",
  find: "Търсене",
  nothingFound: "Няма такова събитие.",
  moreFound: "Показани са първите 20. Напишете повече от заглавието.",

  sourcesHeading: "Източници",
  sourceIsOn: "Включен",
  sourceIsOff: "Изключен",
  neverCollected: "Още не е събиран.",
  noPermission: "Още няма записано разрешение, затова не може да се включи.",
  switchOn: "Включете",
  switchOff: "Изключете",
  switchOffDetails:
    "Когато изключите източник, събитията му веднага спират да са публични. Нищо не се изтрива.",

  blockedHeading: "Спрени податели",
  nobodyBlocked: "Няма спрени податели.",
  blockedDetails:
    "Събитията от тези имейли се отказват веднага. Спирането изтича само след 12 месеца.",
  unblock: "Приемайте отново",

  state: "Състояние",
  source: "Източник",
  sender: "Имейл на човека, който го изпрати",
  toPage: "Вижте публичната страница",
  toDecision: "Решете дали да го публикувате",
  hideHeading: "Скриване на събитието",
  hideDetails:
    "Събитието веднага ще изчезне от сайта, а страницата му ще казва, че не е намерена. Можете да го покажете отново. Не изпращаме имейл.",
  hide: "Скрийте събитието",
  showHeading: "Показване на събитието",
  showDetails:
    "Събитието ще се върне на сайта на същия адрес. Не изпращаме имейл.",
  show: "Покажете събитието отново",
  blockHeading: "Спиране на подателя",
  blockDetails:
    "Събитията му, които чакат, и всички следващи ще бъдат отказани. Подателят ще получи имейл с причината. Спирането изтича след 12 месеца и можете да го прекратите по всяко време.",
  blockAlsoHide: "Скрийте и публикуваните събития от този имейл",
  block: "Спрете подателя",
  isBlocked: "Подателят е спрян. Можете да прекратите това в управлението.",
  toAdminEvent: "Скрийте събитието или спрете подателя",
};

export const adminStates: Record<AdminEventState, string> = {
  ...eventStates,
  hidden: "Скрито",
  sourceOff: "Източникът е изключен",
};

export const adminNotices: Record<AdminNotice, string> = {
  sourceOn: "Източникът е включен. Събитията му отново са публични.",
  sourceOff: "Източникът е изключен. Събитията му вече не са публични.",
  noPermission:
    "Източникът остава изключен, защото още няма записано разрешение.",
  unblocked: "Отново приемаме събития от този имейл.",
  reportClosed: "Съобщението е премахнато.",
  hidden: "Събитието вече не е публично.",
  shown: "Събитието отново е публично.",
  shownSourceOff:
    "Събитието вече не е скрито, но ще е публично едва когато включите източника му.",
  stillWaiting:
    "Събитието още чака решение. Публикувайте го от страницата за преглед.",
  stillRefused: "Събитието е отказано и не може да се покаже оттук.",
  blocked: "Подателят е спрян. Чакащите му събития са отказани.",
  blockedAndHidden:
    "Подателят е спрян. Чакащите му събития са отказани, а публикуваните са скрити.",
  noSender: "Вече не пазим кой е изпратил това събитие.",
  ownAddress: "Това е вашият имейл. Не можете да спрете себе си.",
  notConfirmed:
    "Не можем да потвърдим, че промяната е направена. Опитайте отново след малко.",
  noAnswer:
    "Не получихме отговор от сайта. Проверете връзката с интернет и опитайте отново.",
};

/** `moment` and `now` as ISO 8601. */
export function formatLastCollected(moment: string, now: string): string {
  return `Последно събиране: ${formatSmallDay(moment, now)}.`;
}

export function formatBlockedOn(moment: string, now: string): string {
  return `Спрян на: ${formatSmallDay(moment, now)}.`;
}

export function formatReportedOn(moment: string, now: string): string {
  return `Изпратено: ${formatSmallDay(moment, now)}.`;
}

function formatSmallDay(moment: string, now: string): string {
  const day = formatDay(sofiaDay(moment), now);
  return day.charAt(0).toLowerCase() + day.slice(1);
}
