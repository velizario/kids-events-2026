import type { Ref } from "react";
import { Form } from "react-router";

import {
  type AdminNotice,
  type AdminOverview,
  clicksPer100Visits,
  type FoundEvent,
  FOUND_LIMIT,
  type OpenReport,
  type SiteUse,
  type SourceSwitch,
  type Totals,
} from "../domain/admin";
import { sofiaDay } from "../domain/event-details";
import {
  adminNotices,
  adminStates,
  adminTexts,
  formatBlockedOn,
  formatLastCollected,
  formatReportedOn,
} from "../texts/admin-bg";
import { formatDay } from "../texts/bg";
import { reportTexts } from "../texts/report-bg";
import { formatSource } from "../texts/emails-bg";
import { OTHER_BUTTON } from "./buttons";
import { FormField } from "./form-field";
import { Notice } from "./notice";
import { PageOpening } from "./page-opening";
import { pageSides } from "./page-sides";
import { Part, PARTS } from "./part";

/** What waits for the admin, a search over all events, and the switches. */
export function AdminView({
  asOf,
  overview,
  siteUse,
  wanted,
  found,
  notice,
  headingRef,
  waiting,
}: {
  /** The moment the page was made for, as ISO 8601. */
  asOf: string;
  /** Null if a step failed and the page couldn't be loaded either. */
  overview: AdminOverview | null;
  siteUse: SiteUse | null;
  /** What was searched for, or "". */
  wanted: string;
  /** At most one more than fits. */
  found: FoundEvent[] | null;
  /** What became of the last step. */
  notice: AdminNotice | null;
  headingRef: Ref<HTMLHeadingElement>;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
}) {
  return (
    <main className="wrap-anywhere">
      <PageOpening heading={adminTexts.title} headingRef={headingRef} isWide />
      <div className={`pt-5 pb-8 min-[68rem]:pt-8 ${pageSides(true)}`}>
        {notice && (
          <div className="mb-5">
            <Notice autoFocus>{adminNotices[notice]}</Notice>
          </div>
        )}
        {overview && siteUse ? (
          <div className="min-[68rem]:grid min-[68rem]:grid-cols-2 min-[68rem]:gap-x-14">
            <div className={PARTS}>
              <Waiting events={overview.waiting} asOf={asOf} />
              <Reports
                reports={siteUse.reports}
                asOf={asOf}
                waiting={waiting}
              />
              <Finding wanted={wanted} found={found} asOf={asOf} />
            </div>
            <div
              className={`mt-5.5 border-t border-ink/25 pt-4.5 min-[68rem]:mt-0 min-[68rem]:border-t-0 min-[68rem]:pt-0 ${PARTS}`}
            >
              <Sources
                sources={overview.sources}
                asOf={asOf}
                waiting={waiting}
              />
              <Blocked
                blocked={overview.blocked}
                asOf={asOf}
                waiting={waiting}
              />
              <Numbers counts={siteUse.counts} />
            </div>
          </div>
        ) : (
          <NotLoaded path="/admin" />
        )}
        <a href="/my-events" className="mt-5 inline-block py-2 underline">
          {adminTexts.backToMyEvents}
        </a>
      </div>
    </main>
  );
}

export function NotLoaded({ path }: { path: string }) {
  return (
    <>
      <p>{adminTexts.notLoaded}</p>
      <a href={path} className="mt-2 inline-block py-2 underline">
        {adminTexts.reload}
      </a>
    </>
  );
}

const ITEM = "rounded-2xl border border-line bg-white px-4 py-3";

function Day({ startsAt, asOf }: { startsAt: string | null; asOf: string }) {
  return (
    startsAt && (
      <time dateTime={startsAt}>{formatDay(sofiaDay(startsAt), asOf)}</time>
    )
  );
}

function Waiting({
  events,
  asOf,
}: {
  events: AdminOverview["waiting"];
  asOf: string;
}) {
  return (
    <Part
      id="waiting"
      heading={adminTexts.waitingHeading}
      amount={events.length}
    >
      {events.length === 0 && (
        <p className="mt-2">{adminTexts.nothingWaits}</p>
      )}
      {events.some(({ reviewLink }) => !reviewLink) && (
        <p className="mt-2">{adminTexts.noReviewLink}</p>
      )}
      {events.length > 0 && (
        <ul role="list" className="mt-3 space-y-3">
          {events.map(({ eventId, title, startsAt, reviewLink, isChange }) => (
            <li key={eventId} className={ITEM}>
              <a
                href={reviewLink ?? `/admin/events/${eventId}`}
                className="inline-block py-2 font-bold underline"
              >
                {title}
              </a>
              <p className="text-muted">
                {isChange && <>{adminTexts.isChange}. </>}
                <Day startsAt={startsAt} asOf={asOf} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </Part>
  );
}

function Reports({
  reports,
  asOf,
  waiting,
}: {
  reports: OpenReport[];
  asOf: string;
  waiting: boolean;
}) {
  return (
    <Part
      id="reports"
      heading={adminTexts.reportsHeading}
      amount={reports.length}
    >
      <p className="mt-2">
        {reports.length === 0
          ? adminTexts.noReports
          : adminTexts.reportsDetails}
      </p>
      <ul role="list" className="mt-3 space-y-3">
        {reports.map(({ id, eventId, title, kind, message, reportedAt }) => (
          <li key={id} className={ITEM}>
            <a
              href={`/admin/events/${eventId}`}
              className="inline-block py-2 font-bold underline"
            >
              {title}
            </a>
            <p>{reportTexts.kinds[kind]}</p>
            {message && <p className="mt-1 whitespace-pre-line">„{message}“</p>}
            <p className="mt-1 text-muted">
              {formatReportedOn(reportedAt, asOf)}
            </p>
            <Form method="post" className="mt-3 grid">
              <input type="hidden" name="report" value={id} />
              <button
                type="submit"
                name="intent"
                value="close-report"
                disabled={waiting}
                className={OTHER_BUTTON}
              >
                {adminTexts.closeReport}
                <span className="sr-only">: {title}</span>
              </button>
            </Form>
          </li>
        ))}
      </ul>
    </Part>
  );
}

const AMOUNT = "py-2 pl-4 text-right font-heading text-2xl/none font-black";
const decimals = new Intl.NumberFormat("bg-BG", { maximumFractionDigits: 1 });

function Numbers({ counts: { week, month } }: { counts: SiteUse["counts"] }) {
  const perVisits = (totals: Totals) => {
    const amount = clicksPer100Visits(totals);
    return amount === null ? "–" : decimals.format(amount);
  };
  const rows = [
    [adminTexts.visits, week.visit, month.visit],
    [adminTexts.views, week.view, month.view],
    [adminTexts.clicks, week.click, month.click],
    [adminTexts.clicksPerVisits, perVisits(week), perVisits(month)],
  ];
  return (
    <Part id="numbers" heading={adminTexts.numbersHeading}>
      <p className="mt-2">{adminTexts.numbersDetails}</p>
      <table className="mt-3 w-full">
        <thead>
          <tr>
            <td />
            <th scope="col" className="py-1 pl-3 text-right align-bottom">
              {adminTexts.lastWeek}
            </th>
            <th scope="col" className="py-1 pl-3 text-right align-bottom">
              {adminTexts.lastMonth}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, inWeek, inMonth]) => (
            <tr key={name} className="border-t border-ink/12">
              <th scope="row" className="py-2 text-left font-normal">
                {name}
              </th>
              <td className={AMOUNT}>{inWeek}</td>
              <td className={AMOUNT}>{inMonth}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Part>
  );
}

function Finding({
  wanted,
  found,
  asOf,
}: {
  wanted: string;
  found: FoundEvent[] | null;
  asOf: string;
}) {
  return (
    <Part id="find" heading={adminTexts.findHeading}>
      {/* A plain form, so that the result is a page of its own. */}
      <form method="get" action="/admin#find" className="mt-3 grid gap-3">
        <FormField id="q" label={adminTexts.findLabel} required={false}>
          {(control) => (
            <input
              {...control}
              name="q"
              type="search"
              maxLength={200}
              autoComplete="off"
              defaultValue={wanted}
            />
          )}
        </FormField>
        <button type="submit" className={OTHER_BUTTON}>
          {adminTexts.find}
        </button>
      </form>
      {found?.length === 0 && (
        <p className="mt-3">{adminTexts.nothingFound}</p>
      )}
      {found && found.length > 0 && (
        <ul id="found" role="list" className="mt-3 space-y-3">
          {found.slice(0, FOUND_LIMIT).map((event) => (
            <li key={event.eventId} className={ITEM}>
              <a
                href={`/admin/events/${event.eventId}`}
                className="inline-block py-2 font-bold underline"
              >
                {event.title}
              </a>
              <p className="text-muted">
                {adminStates[event.state]}
                {event.startsAt && " · "}
                <Day startsAt={event.startsAt} asOf={asOf} />
              </p>
            </li>
          ))}
        </ul>
      )}
      {found && found.length > FOUND_LIMIT && (
        <p className="mt-3">{adminTexts.moreFound}</p>
      )}
    </Part>
  );
}

function Sources({
  sources,
  asOf,
  waiting,
}: {
  sources: SourceSwitch[];
  asOf: string;
  waiting: boolean;
}) {
  return (
    <Part id="sources" heading={adminTexts.sourcesHeading}>
      <p className="mt-2">{adminTexts.switchOffDetails}</p>
      <ul role="list" className="mt-3 space-y-3">
        {sources.map(({ name, isEnabled, hasPermission, lastSuccessAt }) => (
          <li
            key={name}
            className={`flex flex-wrap items-center gap-x-4 gap-y-3 ${ITEM}`}
          >
            {/* The button goes below if there is no room beside this. */}
            <div className="min-w-0 flex-[1_1_10rem]">
              <h3 className="text-[1.375rem]">{formatSource(name)}</h3>
              <p className="mt-1 font-bold">
                {isEnabled ? adminTexts.sourceIsOn : adminTexts.sourceIsOff}
              </p>
              <p className="text-muted">
                {lastSuccessAt
                  ? formatLastCollected(lastSuccessAt, asOf)
                  : adminTexts.neverCollected}
              </p>
              {!isEnabled && !hasPermission && (
                <p className="mt-1">{adminTexts.noPermission}</p>
              )}
            </div>
            {(isEnabled || hasPermission) && (
              <Form method="post">
                <input type="hidden" name="intent" value="switch-source" />
                <input type="hidden" name="source" value={name} />
                <button
                  type="submit"
                  name="to"
                  value={isEnabled ? "off" : "on"}
                  disabled={waiting}
                  className={OTHER_BUTTON}
                >
                  {isEnabled ? adminTexts.switchOff : adminTexts.switchOn}
                  <span className="sr-only">: {formatSource(name)}</span>
                </button>
              </Form>
            )}
          </li>
        ))}
      </ul>
    </Part>
  );
}

function Blocked({
  blocked,
  asOf,
  waiting,
}: {
  blocked: AdminOverview["blocked"];
  asOf: string;
  waiting: boolean;
}) {
  if (blocked.length === 0) {
    return (
      <Part id="blocked" heading={adminTexts.blockedHeading}>
        <p className="mt-2">{adminTexts.nobodyBlocked}</p>
      </Part>
    );
  }
  return (
    <Part id="blocked" heading={adminTexts.blockedHeading}>
      <p className="mt-2">{adminTexts.blockedDetails}</p>
      <ul role="list" className="mt-3 space-y-3">
        {blocked.map(({ email, blockedAt }) => (
          <li key={email} className={ITEM}>
            <p className="font-bold">{email}</p>
            <p className="text-muted">{formatBlockedOn(blockedAt, asOf)}</p>
            <Form method="post" className="mt-3 grid">
              <input type="hidden" name="email" value={email} />
              <button
                type="submit"
                name="intent"
                value="unblock"
                disabled={waiting}
                className={OTHER_BUTTON}
              >
                {adminTexts.unblock}
                <span className="sr-only">: {email}</span>
              </button>
            </Form>
          </li>
        ))}
      </ul>
    </Part>
  );
}
