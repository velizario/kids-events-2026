import type { EventState } from "../domain/my-event";
import type { AccountNotice, SignInNotice } from "../domain/sign-in";

export const accountTexts = {
  signInTitle: "Вход за организатори",
  signInIntro:
    "Напишете имейла, от който изпращате събития. Ще ви изпратим код за вход. Парола не е нужна.",
  signInNewAccount: "Ако още нямате профил, ще го направим при първия вход.",
  email: "Имейл",
  sendCode: "Изпратете ми код",
  codeTitle: "Напишете кода",
  codeHint: "Само цифрите. Кодът важи 15 минути.",
  code: "Код от имейла",
  signIn: "Вход",
  noEmailYet:
    "Ако имейлът не дойде до няколко минути, вижте и папката за нежелана поща.",
  sendAnotherCode: "Изпратете нов код",
  otherEmail: "Друг имейл",
  forOrganisers: "За организатори: моите събития",
  sentFromAccount:
    "Събитието се изпраща от вашия профил. Имейлът няма да е публичен.",
  signInToFollow:
    "Ако влезете, ще виждате изпратените събития и какво става с тях. Може и без вход.",
  myEventsTitle: "Моите събития",
  myEventsIntro:
    "Тук са събитията, изпратени от този имейл. Всяко остава в списъка до 30 дни след последната си дата.",
  noEvents: "Още няма изпратени събития от този имейл.",
  toEvent: "Вижте страницата на събитието",
  signOut: "Изход",
  backToMyEvents: "Обратно към моите събития",
  deleteTitle: "Изтриване на профила",
  deleteWhatGoes:
    "Веднага ще изтрием имейла ви и събитията, които не са публични: тези, които чакат одобрение, отказаните и свалените.",
  deleteIsFinal: "Това не може да се върне.",
  deleteWhatStays:
    "Публикуваните събития остават на сайта, но няма да пазим кой ги е изпратил и няма да ги виждате в списъка си.",
  deleteAccount: "Изтрийте профила",
  deletedTitle: "Профилът е изтрит",
  deletedDetails:
    "Изтрихме имейла ви и събитията, които не бяха публични. Може да направите нов профил по всяко време.",
};

/** What became of an event that an organiser sent. */
export const eventStates: Record<EventState, string> = {
  waiting: "Чака одобрение",
  published: "Публикувано",
  cancelled: "Отменено",
  hidden: "Вече не е публично",
  refused: "Отказано",
  over: "Минало",
};

/** Why it didn't work, and what to do. */
export const accountNotices: Record<SignInNotice | AccountNotice, string> = {
  notAccepted:
    "Не можем да изпратим код на този имейл. Проверете го или напишете друг.",
  askedTooOften:
    "В момента не можем да изпратим нов код. Ако вече сте получили код, напишете го тук. Ако не, опитайте отново след няколко минути, а ако пак не стане, след час.",
  codeNotSent: "Не успяхме да изпратим код. Опитайте отново след малко.",
  wrongCode:
    "Този код не е верен или вече не важи. Проверете го или поискайте нов.",
  triedTooOften:
    "Имаше твърде много опити. Изчакайте няколко минути и опитайте отново.",
  codeNotChecked:
    "Не успяхме да проверим кода. Опитайте отново след малко.",
  notDeleted:
    "Не можем да потвърдим, че профилът е изтрит. Опитайте отново след малко.",
  noAnswer:
    "Не получихме отговор от сайта. Проверете връзката с интернет и опитайте отново.",
};

export function formatSignedInAs(email: string): string {
  return `Влезли сте като ${email}.`;
}

export function formatCodeSent(email: string): string {
  return `Изпратихме код на ${email}.`;
}
