// The deployment runs this file in plain Node.js, so it can import only types.
import type { EventFilters, Shortcut } from "../domain/event-filters";
import type {
  DateMistake,
  DateRow,
  FieldMistakes,
} from "../domain/submission";
import type { Decision, ReasonMistake, ReviewNotice } from "../domain/review";
import type { SubmissionNotice } from "../domain/submission-step";

export const texts = {
  siteName: "Детски събития в София",
  headline: "Къде с децата?",
  siteDescription: "Събития за деца в София на едно място.",
  upcomingEvents: "Предстоящи събития",
  moreEvents: "Още събития",
  loadingPage: "Зарежда се…",
  listOutdated: "Списъкът може да е остарял.",
  listRefreshed: "Списъкът е обновен.",
  loadingMore: "Зареждат се още събития…",
  loadingMoreFailed: "Не успяхме да заредим още събития.",
  tryAgain: "Опитайте отново",
  allEventsShown: "Това са всички събития.",
  noUpcomingEvents: "В момента няма предстоящи събития.",
  noEventsFound: "Няма събития за избраните филтри.",
  noCertainMatch: "Няма събития, които със сигурност отговарят на избора ви.",
  unsureEvents: "Може би подходящи",
  unsureReason: "При тези събития не е посочено всичко, което избрахте.",
  noMoreEvents: "Няма повече събития.",
  backToListStart: "Към началото на списъка",
  notFoundTitle: "Страницата не е намерена",
  notFoundDetails: "Проверете адреса или се върнете в началото.",
  backToHome: "Към началото",
  errorTitle: "Нещо се обърка",
  errorDetails: "Опитайте отново след малко.",
  agesNotStated: "възраст: не е посочена",
  areaNotStated: "район: не е посочен",
  priceNotStated: "цена: не е посочена",
  venueNotStated: "място: не е посочено",
  addressNotStated: "адрес: не е посочен",
  descriptionNotStated: "описание: не е посочено",
  free: "Безплатно",
  backToList: "Към всички събития",
  datesHeading: "Дати и часове",
  practicalHeading: "Място и организатор",
  descriptionHeading: "За събитието",
  noUpcomingDates: "Няма предстоящи дати.",
  cancelled: "Събитието е отменено.",
  cancelledDetails:
    "Организаторът съобщи, че няма да се състои. Датите по-долу вече не важат.",
  lastDate: "Последна дата",
  directions: "Упътване",
  toCalendar: "В календара",
  fewerDays: "Покажете по-малко дни",
  // „часа“, after an hour.
  hourMark: "ч.",
  city: "София",
  toOrganiser: "Към сайта на организатора",
  opensNewTab: "отваря се в нов раздел",
  share: "Споделете събитието",
  linkCopied: "Връзката е копирана.",
  linkNotCopied: "Не успяхме да копираме връзката.",
  filters: "Филтри",
  dayFilter: "Ден",
  timeFilter: "Начален час",
  ageFilter: "Възраст на детето",
  categoryFilter: "Вид",
  areaFilter: "Район",
  priceFilter: "Цена",
  anyChoice: "Всички",
  applyFilters: "Покажете събитията",
  clearFilters: "Изчистете филтрите",
  tooLargeTitle: "Текстът е твърде дълъг",
  tooLargeDetails:
    "Не успяхме да приемем написаното. Моля, попълнете формуляра отново, с описание до 2000 знака.",
  backToForm: "Към формуляра",
  submitTitle: "Изпратете събитие",
  submitIntro:
    "Попълнете данните и вижте как ще изглежда събитието. Събитието става публично едва след като го одобрим.",
  noChildrenData:
    "Не пишете лични данни на деца, например имена, телефони или училище.",
  mistakesTitle: "Грешки",
  mistakesHeading: "Поправете тези грешки",
  required: "задължително",
  optional: "по избор",
  /** What stands before and after the star. */
  starExplanation: { before: "Полетата със", after: "са задължителни." },
  choose: "Изберете",
  writeKind: "Напишете вида",
  writeKindExample: "Или напишете, например „Театър“",
  unknownKind: "Няма такъв вид. Изберете от списъка или „Друго“.",
  eventPart: "Събитието",
  placePart: "Къде",
  audiencePart: "За кого и на каква цена",
  organiserPart: "Кой организира",
  ageRange: "Възраст",
  priceRange: "Цена в евро",
  datesHint:
    "До 10 дати, с часовете в София. За всяка дата са нужни ден и начален час. Редовете, които оставите празни, не се броят.",
  addDate: "Добавете още една дата",
  priceHint:
    "Ако цената е една, попълнете само „От“. Ако не я знаете, оставете всичко празно.",
  venueHint: "Например: Културен дом, зала 2",
  organiserHint: "Името ще се вижда от всички.",
  organiserUrlHint: "Целият адрес, например https://example.com",
  contactEmailHint:
    "Няма да го публикуваме. Използваме го само за това събитие.",
  toPrivacyNotice: "Какво правим с личните ви данни",
  toPreview: "Вижте как ще изглежда",
  previewTitle: "Преглед",
  previewHeading: "Така ще изглежда събитието",
  // True also when an earlier try may have arrived without an answer.
  previewOnly:
    "Това е само преглед. За да изпратите събитието, натиснете „Изпратете събитието“ долу.",
  yourEmail: "Вашият имейл",
  emailNotPublic: "Той няма да е публичен.",
  send: "Изпратете събитието",
  changeDetails: "Променете данните",
  toTerms: "Условия за ползване",
  toPrivacy: "Лични данни",
  trapLabel: "Оставете това поле празно",
  sentTitle: "Получихме събитието",
  sentDetails:
    "Благодарим ви! Ще го прегледаме. Събитието става публично едва след като го одобрим.",
  resultByEmail: "Ще ви изпратим имейл с резултата.",
  sendAnother: "Изпратете друго събитие",
};

/** The names of the form's fields, in the order in which they come. */
export const fieldLabels: Record<keyof FieldMistakes, string> = {
  title: "Заглавие",
  category: "Вид",
  description: "Описание",
  dates: "Дати и часове",
  venue: "Място",
  address: "Адрес",
  area: "Район",
  // In a group that says of what.
  ageMin: "От",
  ageMax: "До",
  priceMin: "От",
  priceMax: "До",
  free: "Безплатно",
  organiser: "Име на организатора",
  organiserUrl: "Сайт на организатора",
  contactEmail: "Вашият имейл",
};

export const datePartLabels: Record<keyof DateRow, string> = {
  day: "Ден",
  start: "Начало",
  end: "Край",
};

export const timeNames = {
  morning: "Сутрин (до 12 ч.)",
  afternoon: "Следобед (12–17 ч.)",
  evening: "Вечер (от 17 ч.)",
};

export const categoryNames = {
  theatre: "Театър",
  workshop: "Работилница",
  concert: "Концерт",
  museum: "Музей",
  festival: "Фестивал",
  sport: "Спорт",
  other: "Друго",
};

export const priceNames = {
  free: "Безплатно",
  "10": "До 10 €",
  "20": "До 20 €",
};

/** Links to common choices of filters. */
export const shortcutNames: Record<Shortcut, string> = {
  weekend: "Събота и неделя",
  free: "Безплатни",
  morning: "Сутрин",
};

/** Why what a visitor sent didn't lead on, and what to do. */
export const submissionNotices: Record<SubmissionNotice, string> = {
  noAnswer:
    "Не получихме отговор от сайта. Написаното е още тук. Проверете връзката с интернет и опитайте отново.",
  // Like the one above, it doesn't say that the event wasn't stored: maybe only
  // the answer is missing.
  notConfirmed:
    "Не можем да потвърдим, че получихме събитието. Написаното е още тук. Опитайте отново след малко. Едно и също събитие няма да се запише два пъти.",
  signedOut:
    "Вече не сте влезли в профила си. Написаното е още тук. Отворете входа за организатори в нов раздел, влезте и опитайте отново тук.",
  changeWaits:
    "Тази промяна не е записана, защото друга ваша промяна на събитието вече чака одобрение. Написаното е още тук. Отворете „Моите събития“ в нов раздел, оттеглете първата промяна и опитайте отново тук.",
  notChangeable:
    "Промяната не е записана. Събитието вече не може да се променя, защото е отменено, скрито или минало. Написаното е още тук. В „Моите събития“ ще видите какво е станало.",
  tooLarge:
    "Текстът е твърде дълъг. Съкратете описанието до 2000 знака и опитайте отново.",
  tooMany:
    "През последния час получихме твърде много събития и не можем да приемем вашето сега. Опитайте отново след един час. Написаното остава тук, докато страницата е отворена.",
  trapFilled:
    "Не успяхме да приемем формуляра. Написаното е още тук. Моля, опитайте отново.",
};

/** What to do about each mistake in the form for sending an event. */
export const fieldMistakes: {
  [Field in keyof FieldMistakes]: Record<FieldMistakes[Field], string>;
} = {
  title: {
    missing: "Напишете заглавие.",
    tooLong: "Съкратете заглавието до 120 знака.",
    unreadable:
      "В заглавието има знак, който не можем да запазим. Изтрийте този знак и опитайте отново.",
  },
  category: {
    missing: "Изберете вид на събитието.",
    unknown: "Изберете вид на събитието от списъка.",
  },
  description: {
    missing: "Напишете описание.",
    tooLong: "Съкратете описанието до 2000 знака.",
    unreadable:
      "В описанието има знак, който не можем да запазим. Изтрийте този знак и опитайте отново.",
  },
  dates: {
    missing: "Добавете поне една дата с начален час.",
    tooMany: "Оставете най-много 10 дати.",
  },
  venue: {
    missing: "Напишете името на мястото, например театър или парк.",
    tooLong: "Съкратете името на мястото до 120 знака.",
    unreadable:
      "В името на мястото има знак, който не можем да запазим. Изтрийте този знак и опитайте отново.",
  },
  address: {
    missing: "Напишете адрес.",
    tooLong: "Съкратете адреса до 200 знака.",
    unreadable:
      "В адреса има знак, който не можем да запазим. Изтрийте този знак и опитайте отново.",
  },
  area: {
    unknown: "Изберете район от списъка или го оставете празен.",
  },
  ageMin: {
    missing: "Изберете от каква възраст е събитието.",
    unknown: "Изберете най-малката възраст от списъка.",
  },
  ageMax: {
    unknown: "Изберете най-голямата възраст от списъка или я оставете празна.",
    belowYoungest: "Изберете най-голяма възраст, която не е под най-малката.",
  },
  free: {
    withPrice: "Изберете „Безплатно“ или напишете цена, но не и двете.",
  },
  priceMin: {
    missing: "Напишете и най-ниската цена.",
    invalid:
      "Напишете цената само като число с най-много две цифри след запетаята, например 7,50.",
    tooHigh: "Напишете цена до 999 999,99 €.",
  },
  priceMax: {
    invalid:
      "Напишете най-високата цена само като число с най-много две цифри след запетаята, например 12,50.",
    tooHigh: "Напишете най-висока цена до 999 999,99 €.",
    belowLowest: "Напишете най-висока цена, която не е под най-ниската.",
  },
  organiser: {
    missing: "Напишете кой организира събитието.",
    tooLong: "Съкратете името на организатора до 120 знака.",
    unreadable:
      "В името на организатора има знак, който не можем да запазим. Изтрийте този знак и опитайте отново.",
  },
  organiserUrl: {
    invalid:
      "Напишете целия адрес на сайта, без интервали. Той започва с https:// или http://, с малки букви. Ако сте го поставили, напишете го на ръка.",
    tooLong: "Напишете по-кратък адрес на сайта, до 500 знака.",
    unreadable:
      "В адреса на сайта има знак, който не можем да запазим. Изтрийте този знак и опитайте отново.",
  },
  contactEmail: {
    missing: "Напишете имейла си.",
    invalid:
      "Проверете имейла си. Той трябва да е като ime@example.com. Ако сте го поставили, напишете го на ръка.",
    notLatin:
      "Напишете имейла си само с латински букви, без ударения. Букви като „а“, „е“ и „о“ изглеждат еднакво на кирилица и на латиница, затова го напишете отново.",
    tooLong: "Напишете по-кратък имейл, до 254 знака.",
    unreadable:
      "В имейла има знак, който не можем да запазим. Изтрийте този знак и опитайте отново.",
  },
};

/** The same for one row of dates. */
export const dateMistakes: Record<DateMistake, string> = {
  missingDay: "Изберете дата.",
  missingStart: "Изберете начален час.",
  invalidDay: "Няма такава дата. Проверете деня, месеца и годината.",
  invalidTime: "Напишете часа с четири цифри, например 09:30.",
  skippedTime:
    "Този час го няма, защото тогава часовникът се мести напред. Изберете друг.",
  past: "Това време вече е минало. Изберете по-късна дата или час.",
  tooFar: "Изберете дата най-много една година напред.",
  repeated: "Тази дата и начален час вече са въведени. Променете ги.",
  endNotAfterStart: "Изберете край след началото, в същия ден.",
  tooLong: "Изберете край най-много 24 часа след началото.",
};

/** The page on which the admin decides on a sent event. */
export const reviewTexts = {
  title: "Преглед на изпратено събитие",
  decidedTitle: "Вече е решено",
  heading: "Решете дали да публикувате събитието",
  overHeading: "Събитието вече е минало",
  details:
    "Изпратено е през сайта и още не е публично. Ето как ще изглежда страницата му. Решавате под него.",
  senderEmail: "Имейл на човека, който го изпрати",
  firstStands: "Първото решение остава и не може да се промени тук.",
  withdrawnDetails:
    "Човекът, който го изпрати, се отказа. Няма какво да решавате.",
  changeHeading: "Решете дали да приемете промяната",
  changeDetails:
    "Организаторът иска да промени публикувано събитие. По-долу е какво се променя и как ще изглежда страницата. Решавате под нея.",
  changesHeading: "Какво се променя",
  before: "Беше",
  after: "Ще стане",
  nothingDiffers: "Няма разлика между старите и новите данни.",
  changeOfHidden:
    "Събитието сега е скрито. Ако приемете промяната, то остава скрито, но с новите данни.",
  toPublicVersion: "Вижте страницата сега",
  acceptHeading: "Приемане на промяната",
  acceptDetails:
    "Новите данни веднага ще заменят старите. Организаторът ще получи имейл.",
  accept: "Приемете промяната",
  refuseChangeHeading: "Отказване на промяната",
  refuseChangeDetails:
    "Старите данни остават. Организаторът ще получи имейл. Ако напишете причина, тя ще е в него.",
  refuseChange: "Откажете промяната",
  toEvent: "Вижте страницата на събитието",
  eventNotShown: "В момента не можем да покажем събитието.",
  publishHeading: "Публикуване на събитието",
  publishDetails:
    "Събитието веднага ще стане публично. Човекът, който го изпрати, ще получи имейл.",
  publish: "Публикувайте събитието",
  refuseHeading: "Отказване на събитието",
  refuseDetails:
    "Събитието няма да стане публично. Човекът, който го изпрати, ще получи имейл. Ако напишете причина, тя ще е в него.",
  refuse: "Откажете събитието",
  reason: "Причина",
  reasonHint: "До 500 знака.",
};

/** Why nothing was decided, and what to do. */
export const reviewNotices: Record<ReviewNotice, string> = {
  noAnswer:
    "Не получихме отговор от сайта. Проверете връзката с интернет и опитайте отново. Ако решението вече е записано, ще го видите тук.",
  notConfirmed:
    "Не можем да потвърдим, че решението е записано. Опитайте отново след малко. Ако вече е записано, ще го видите тук.",
  over: "Всички дати на събитието вече са минали. Затова не може да го публикувате, а само да го откажете.",
};

/** What to do about each mistake in the reason. */
export const reviewMistakes: Record<ReasonMistake, string> = {
  tooLong: "Съкратете причината до 500 знака.",
  unreadable:
    "В причината има знак, който не можем да запазим. Изтрийте този знак и опитайте отново.",
};

export function formatDecision(
  decision: Decision,
  isPublic: boolean,
  isChange: boolean,
): string {
  if (isChange) return `Вече е решено: промяната е ${changeResults[decision]}.`;
  if (decision === "withdrawn") return "Вече е решено: събитието е оттеглено.";
  const result =
    decision === "refused"
      ? "отказано"
      : isPublic
        ? "публикувано"
        : "одобрено, но сега не е публично";
  return `Вече е решено: събитието е ${result}.`;
}

const changeResults: Record<Decision, string> = {
  approved: "приета",
  refused: "отказана",
  withdrawn: "оттеглена",
};

export function formatRefusalReason(reason: string | null): string {
  return reason === null ? "Не е посочена причина." : `Причина: ${reason}`;
}

// Written out by hand where possible: the server and every browser must render
// the same text, and their locale data differs.
function formatNumber(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(".", ",");
}

const sofiaClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The time of an ISO 8601 moment in Sofia, as HH:MM. */
export function formatTime(moment: string): string {
  const parts = sofiaClock.formatToParts(new Date(moment));
  const part = (type: "hour" | "minute") =>
    parts.find((p) => p.type === type)?.value;
  return `${part("hour")}:${part("minute")}`;
}

const weekdays = [
  "Неделя",
  "Понеделник",
  "Вторник",
  "Сряда",
  "Четвъртък",
  "Петък",
  "Събота",
];

const months = [
  "януари",
  "февруари",
  "март",
  "април",
  "май",
  "юни",
  "юли",
  "август",
  "септември",
  "октомври",
  "ноември",
  "декември",
];

const sofiaYear = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  year: "numeric",
});

/** What a calendar page shows of a day; read in this order, it is the heading. */
export type DayParts = {
  weekday: string;
  date: string;
  month: string;
  /** Null when it is the current one. */
  year: string | null;
};

/**
 * The parts of a YYYY-MM-DD date. The year is left out when it is the current
 * one in Sofia at `now`, an ISO 8601 moment. Without `now` it is always there.
 */
export function dayParts(day: string, now: string | null): DayParts {
  // A date without a time is midnight in UTC, so only UTC gives it back.
  const date = new Date(day);
  const year = String(date.getUTCFullYear());
  const isThisYear = now !== null && year === sofiaYear.format(new Date(now));
  return {
    weekday: weekdays[date.getUTCDay()],
    date: String(date.getUTCDate()),
    month: months[date.getUTCMonth()],
    year: isThisYear ? null : `${year} г.`,
  };
}

/** `day` and `now` as for `dayParts`. */
function formatDate(day: string, now: string | null): string {
  const { date, month, year } = dayParts(day, now);
  return year === null ? `${date} ${month}` : `${date} ${month} ${year}`;
}

/** The same date as a heading, with its weekday. */
export function formatDay(day: string, now: string | null): string {
  return `${dayParts(day, now).weekday}, ${formatDate(day, now)}`;
}

/** `day` and `now` as for `formatDay`. */
export function formatLastCheck(day: string, now: string): string {
  return `Последна проверка: ${formatDate(day, now)}`;
}

/** For a card. A year isn't needed: it was at most some days ago. */
export function formatUnchecked(day: string): string {
  return `Не е проверявано от ${formatDate(day, day)}`;
}

/** For the event's own page. `day` and `now` as for `formatDay`. */
export function formatUncheckedWarning(day: string, now: string): string {
  // With a year, the date already ends with a full stop.
  const date = formatDate(day, now).replace(/\.?$/, ".");
  return `Не сме проверявали това събитие от ${date} Може да е променено или отменено. Попитайте организатора, преди да тръгнете.`;
}

export function formatAdded(count: number): string {
  return count === 1
    ? "Добавено е 1 събитие."
    : `Добавени са ${count} събития.`;
}

export function formatAges(min: number | null, max: number | null): string {
  if (min === null) {
    return max === null ? texts.agesNotStated : `до ${max} г.`;
  }
  if (max === null) return `от ${min} г.`;
  return min === max ? `${min} г.` : `${min}–${max} г.`;
}

/** A highest price never comes without a lowest one. */
export function formatPrice(min: number | null, max: number | null): string {
  if (min === null) return texts.priceNotStated;
  if (max === null) return `от ${formatNumber(min)} €`;
  if (min === 0 && max === 0) return texts.free;
  const range =
    min === max
      ? formatNumber(min)
      : `${formatNumber(min)}–${formatNumber(max)}`;
  return `${range} €`;
}

/** Opens the days that a page doesn't show at first. */
export function formatMoreDays(count: number): string {
  return count === 1 ? "Покажете още 1 ден" : `Покажете още ${count} дни`;
}

export function formatOrganiser(name: string | null): string {
  return `организатор: ${name ?? "не е посочен"}`;
}

/** A day of the week, where 1 is Monday and 7 is Sunday. */
export function formatWeekday(day: number): string {
  return weekdays[day % 7];
}

export function formatAgeChoice(age: number): string {
  return age === 0 ? "Под 1 г." : `${age} г.`;
}

/** One row of dates in the form, counted from 1. */
export function formatDateRow(number: number): string {
  return `Дата ${number}`;
}

/** At least one filter is chosen. `areaName` is the name of the chosen area. */
export function formatChosenFilters(
  { days, times, categories, age, price }: EventFilters,
  areaName: string | null,
): string {
  const names = [
    ...days.map((day) => formatWeekday(day).toLowerCase()),
    ...times.map((time) => timeNames[time].replace(/ \(.*/, "").toLowerCase()),
    ...categories.map((category) => categoryNames[category].toLowerCase()),
    ...(age === null ? [] : [age === 0 ? "дете под 1 г." : `дете на ${age} г.`]),
    ...(areaName === null ? [] : [areaName]),
    ...(price === null ? [] : [priceNames[price].toLowerCase()]),
  ];
  return `Избрани филтри: ${names.join(", ")}`;
}

/** An event's title for shared links, where the page's notice isn't seen. */
export function formatEventTitle(event: {
  title: string;
  isCancelled?: true;
}): string {
  return event.isCancelled ? `Отменено: ${event.title}` : event.title;
}
