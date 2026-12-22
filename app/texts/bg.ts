export const texts = {
  siteName: "Детски събития в София",
  siteDescription: "Събития за деца в София на едно място.",
  comingSoon: "Подготвяме сайта.",
  notFoundTitle: "Страницата не е намерена",
  notFoundDetails: "Проверете адреса или се върнете в началото.",
  backToHome: "Към началото",
  errorTitle: "Нещо се обърка",
  errorDetails: "Опитайте отново след малко.",
  agesNotStated: "възраст: не е посочена",
  areaNotStated: "район: не е посочен",
  priceNotStated: "цена: не е посочена",
  free: "Безплатно",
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

export function formatAges(min: number | null, max: number | null): string {
  if (min === null) {
    return max === null ? texts.agesNotStated : `до ${max} г.`;
  }
  if (max === null) return `над ${min} г.`;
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
