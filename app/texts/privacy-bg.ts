/** Who is responsible for personal data, and where people can write to them. */
export const RESPONSIBLE_NAME = "Велизар Стоянов";
export const CONTACT_EMAIL = "velizar.stoyanov@gmail.com";

/** To be changed with every change of the text below. */
const LAST_CHANGED = "23 декември 2026 г.";

type TextLink = { text: string; href: string };

const contactEmail: TextLink = {
  text: CONTACT_EMAIL,
  href: `mailto:${CONTACT_EMAIL}`,
};

export const privacyNotice: {
  title: string;
  lastChanged: string;
  /** The parts of a text follow each other without anything between them. */
  sections: { heading: string; text: (string | TextLink)[] }[];
} = {
  title: "Лични данни",
  lastChanged: `Последна промяна: ${LAST_CHANGED}`,
  sections: [
    {
      heading: "Кой отговаря за данните ви",
      text: [`${RESPONSIBLE_NAME}. Пишете ни на `, contactEmail, "."],
    },
    {
      heading: "Когато изпратите събитие",
      text: [
        "Пазим имейла ви, часа на изпращане и код, изчислен от изпратеното. Използваме имейла само за да проверим събитието и да се свържем с вас за него. Часът и кодът ни помагат да спираме спама и повторенията. Не ги публикуваме. Без имейл не можем да приемем събитието.",
      ],
    },
    {
      heading: "Какво става публично",
      text: [
        "Ако одобрим събитието, всички виждат данните за него, включително името на организатора. Не пишете лични данни на деца или на хора, които не са съгласни.",
      ],
    },
    {
      heading: "На какво основание",
      text: [
        "Имаме законен интерес да проверяваме събитията, преди да ги публикуваме (чл. 6, пар. 1, буква „е“ от Регламент (ЕС) 2016/679).",
      ],
    },
    {
      heading: "Докога",
      text: [
        "Изтриваме имейла ви, часа и кода 30 дни след последната дата на събитието. Ако събитието не е публикувано дотогава, изтриваме и него.",
      ],
    },
    {
      heading: "Когато разглеждате сайта",
      text: [
        "Cloudflare обработва технически данни, като IP адреса ви, за да ви покаже сайта и да го пази. Не използваме бисквитки за проследяване и не искаме данни за деца.",
      ],
    },
    {
      heading: "Кой обработва данните вместо нас",
      text: [
        "Supabase пази базата данни във Франкфурт, Германия. Cloudflare доставя сайта. Двете фирми може да обработват технически данни и извън ЕС.",
      ],
    },
    {
      heading: "Вашите права",
      text: [
        "Можете да поискате да видите, поправите или изтриете данните си, да ограничим използването им, или да възразите срещу него. Пишете ни на ",
        contactEmail,
        ". Можете и да подадете жалба до Комисията за защита на личните данни: ",
        { text: "www.cpdp.bg", href: "https://www.cpdp.bg" },
        ".",
      ],
    },
  ],
};
