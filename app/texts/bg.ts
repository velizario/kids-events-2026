// The deployment runs this file in plain Node.js, so it can import only types.
import type { EventFilters } from "../domain/event-filters";
import type { DateMistake, FieldMistakes } from "../domain/submission";

export const texts = {
  siteName: "Детски събития в София",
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
  practicalHeading: "Място, цена и организатор",
  descriptionHeading: "Описание",
  noUpcomingDates: "Няма предстоящи дати.",
  lastDate: "Последна дата",
  directions: "Упътване",
  addToCalendar: "Добавете в календара",
  city: "София",
  toOrganiser: "Към сайта на организатора",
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

/**
 * A YYYY-MM-DD date. It has the year unless that is the current one in Sofia at
 * `now`, an ISO 8601 moment.
 */
function formatDate(day: string, now: string): string {
  // A date without a time is midnight in UTC, so only UTC gives it back.
  const date = new Date(day);
  const year = String(date.getUTCFullYear());
  const text = `${date.getUTCDate()} ${months[date.getUTCMonth()]}`;
  return year === sofiaYear.format(new Date(now)) ? text : `${text} ${year} г.`;
}

/** The same date as a heading, with its weekday. */
export function formatDay(day: string, now: string): string {
  return `${weekdays[new Date(day).getUTCDay()]}, ${formatDate(day, now)}`;
}

/** `day` and `now` as for `formatDay`. */
export function formatLastCheck(day: string, now: string): string {
  return `Последна проверка: ${formatDate(day, now)}`;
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

/** Tells the calendar links of one day apart. */
export function formatAddToCalendarAt(time: string): string {
  return `${texts.addToCalendar} за ${time}`;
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
