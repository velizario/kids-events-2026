import type {
  ReportKind,
  ReportMistakes,
  ReportNotice,
} from "../domain/report";

export const reportTexts = {
  link: "Съобщете за грешка",
  title: "Съобщете за грешка",
  about: "Събитие",
  details:
    "Кажете ни какво не е вярно. Ще проверим и ще поправим данните. Не отговаряме на отделните съобщения.",
  noPersonalData:
    "Не пишете имена, телефони или други лични данни. Не пазим кой е изпратил съобщението.",
  toPrivacy: "Какво правим с данните",
  kind: "Какво не е вярно",
  choose: "Изберете",
  kinds: {
    time: "Датата или часът",
    place: "Мястото",
    price: "Цената или възрастта",
    cancelled: "Събитието е отменено",
    other: "Друго",
  } satisfies Record<ReportKind, string>,
  message: "Какво е вярното",
  messageHint: "До 500 знака.",
  send: "Изпратете",
  backToEvent: "Обратно към събитието",
  sentTitle: "Благодарим ви!",
  sentDetails: "Получихме съобщението и ще проверим данните за събитието.",
};

export const reportMistakes = {
  kind: { missing: "Изберете какво не е вярно." },
  message: {
    tooLong: "Текстът е твърде дълъг. Съкратете го до 500 знака.",
    unreadable:
      "В текста има знак, който не можем да запазим. Изтрийте го и опитайте отново.",
  },
} satisfies {
  [Field in keyof Required<ReportMistakes>]: Record<
    NonNullable<ReportMistakes[Field]>,
    string
  >;
};

export const reportNotices: Record<ReportNotice, string> = {
  noAnswer:
    "Не получихме отговор от сайта. Проверете връзката с интернет и опитайте отново.",
  notConfirmed:
    "Не можем да потвърдим, че съобщението е получено. Опитайте отново след малко.",
  tooMany:
    "В момента получаваме твърде много съобщения. Опитайте отново след час.",
  tooLarge: "Съобщението е твърде голямо. Съкратете го и опитайте отново.",
  trapFilled:
    "Попълнено е едно скрито поле, което трябва да е празно. Изчистихме го. Опитайте отново.",
};
