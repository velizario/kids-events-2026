import type { ComponentProps, MouseEvent } from "react";
import { Link } from "react-router";

import {
  AGES,
  AREA_NAMES,
  AREAS,
  CATEGORIES,
  chosenShortcut,
  DAYS,
  type EventFilters,
  filterQuery,
  listHref,
  NO_FILTERS,
  PRICES,
  type Shortcut,
  SHORTCUTS,
  TIMES,
} from "../domain/event-filters";
import {
  categoryNames,
  formatAgeChoice,
  formatChosenFilters,
  formatWeekday,
  priceNames,
  shortcutNames,
  texts,
  timeNames,
} from "../texts/bg";

type Option = { value: string | number; name: string };

/** The button that opens the panel, and the shortcuts beside it. */
const pillStyle =
  "px-[clamp(0.75rem,4vw,1rem)] pt-2.5 pb-2.75 font-heading text-[1.375rem]/none font-black";

/**
 * The panel for choosing filters, closed at first, links to common choices, and
 * the chosen filters written out below. The panel is a plain form, so all of it
 * works without scripts too.
 */
export function EventFilterPanel({
  filters,
  onApply,
  onClear,
  onShortcut,
}: {
  filters: EventFilters;
  onApply: ComponentProps<"form">["onSubmit"];
  onClear: () => void;
  onShortcut: (
    click: MouseEvent<HTMLAnchorElement>,
    shortcut: Shortcut,
  ) => void;
}) {
  const allEvents = listHref(NO_FILTERS);
  const isFiltered = filterQuery(filters) !== "";
  const areaName = filters.area && AREA_NAMES[filters.area];
  const chosen = chosenShortcut(filters);

  return (
    <>
      <div className="flex flex-wrap items-start gap-2.25">
        {/* A parent can open it before the scripts run. It then stays open. */}
        <details
          suppressHydrationWarning
          className="rounded-3xl border-2 border-ink open:mr-[max(0px,calc(100%-36rem))] open:w-full open:bg-white not-open:bg-ink not-open:text-white"
        >
          <summary className={`cursor-pointer rounded-3xl ${pillStyle}`}>
            {texts.filters}
          </summary>
          {/* A browser that fills in earlier choices would contradict the list. */}
          <form
            method="get"
            action={allEvents}
            onSubmit={onApply}
            autoComplete="off"
            className="grid gap-5 px-4 pt-2 pb-4"
          >
            <CheckboxGroup
              name="day"
              legend={texts.dayFilter}
              options={DAYS.map((day) => ({
                value: day,
                name: formatWeekday(day),
              }))}
              chosen={filters.days}
            />
            <CheckboxGroup
              name="time"
              legend={texts.timeFilter}
              options={TIMES.map((time) => ({
                value: time,
                name: timeNames[time],
              }))}
              chosen={filters.times}
            />
            <SelectList
              name="age"
              label={texts.ageFilter}
              options={AGES.map((age) => ({
                value: age,
                name: formatAgeChoice(age),
              }))}
              chosen={filters.age}
            />
            <CheckboxGroup
              name="category"
              legend={texts.categoryFilter}
              options={CATEGORIES.map((category) => ({
                value: category,
                name: categoryNames[category],
              }))}
              chosen={filters.categories}
            />
            <SelectList
              name="area"
              label={texts.areaFilter}
              options={AREAS.map((area) => ({
                value: area,
                name: AREA_NAMES[area],
              }))}
              chosen={filters.area}
            />
            <SelectList
              name="price"
              label={texts.priceFilter}
              options={PRICES.map((price) => ({
                value: price,
                name: priceNames[price],
              }))}
              chosen={filters.price}
            />
            <button
              type="submit"
              className="rounded-2xl bg-action px-4 py-3 text-center font-bold text-white"
            >
              {texts.applyFilters}
            </button>
          </form>
        </details>
        {(Object.keys(SHORTCUTS) as Shortcut[]).map((shortcut) => (
          <Link
            key={shortcut}
            to={listHref(SHORTCUTS[shortcut])}
            onClick={(click) => onShortcut(click, shortcut)}
            aria-current={shortcut === chosen ? "true" : undefined}
            className={`flex items-center gap-2 rounded-full border-2 border-ink aria-[current=true]:bg-tile-sun ${pillStyle}`}
          >
            {shortcut === chosen && <Tick />}
            {shortcutNames[shortcut]}
          </Link>
        ))}
      </div>
      {isFiltered && (
        <div className="mt-3 max-w-xl">
          <p>{formatChosenFilters(filters, areaName)}</p>
          <Link
            to={allEvents}
            onClick={onClear}
            className="inline-block py-2 underline"
          >
            {texts.clearFilters}
          </Link>
        </div>
      )}
    </>
  );
}

/** Says without colour which shortcut is chosen; `aria-current` says it too. */
function Tick() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-4 shrink-0 fill-none stroke-current stroke-3 [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path d="M2 9l4 4 8-10" />
    </svg>
  );
}

/** The browser's own boxes, because their tick doesn't rely on colour. */
function CheckboxGroup({
  name,
  legend,
  options,
  chosen,
}: {
  name: string;
  legend: string;
  options: Option[];
  chosen: Option["value"][];
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="font-bold">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border border-ink px-3 py-2 has-checked:bg-tile-sun"
          >
            <input
              type="checkbox"
              name={name}
              value={option.value}
              defaultChecked={chosen.includes(option.value)}
              className="size-5 accent-ink"
            />
            {option.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SelectList({
  name,
  label,
  options,
  chosen,
}: {
  name: string;
  label: string;
  options: Option[];
  chosen: Option["value"] | null;
}) {
  const id = `filter-${name}`;
  return (
    <div>
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={chosen ?? ""}
        className="mt-2 block min-h-11 w-full rounded-2xl border border-ink bg-white px-3 py-2"
      >
        <option value="">{texts.anyChoice}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );
}
