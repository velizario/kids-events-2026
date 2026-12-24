// Small enough that the build would otherwise write it into the page.
import scene from "../scene/sofia.svg?no-inline";
import { accountTexts } from "../texts/accounts-bg";
import { texts } from "../texts/bg";
import { SIDES } from "./page-sides";

/** The start of the home page: the site's name, what it is for, and its links. */
export function HomeOpening({ hasAccounts }: { hasAccounts: boolean }) {
  return (
    <header className="bg-sky">
      <div
        className={`flex flex-wrap items-center justify-between gap-x-1 gap-y-2 py-3.5 ${SIDES}`}
      >
        {/* As wide as its first two words, so it has two lines. */}
        <h1 className="max-w-[6em] text-[clamp(1.375rem,6.9vw,1.6875rem)]/[0.88] text-action min-[47.5rem]:text-[2.0625rem]/[0.88]">
          {texts.siteName}
        </h1>
        <div className="flex items-center gap-5.5 font-heading text-[clamp(1.0625rem,5.3vw,1.375rem)]/none font-black">
          {/* On a phone it is at the foot of the page. */}
          {hasAccounts && (
            <a href="/my-events" className="hidden py-3 min-[47.5rem]:block">
              {accountTexts.forOrganisers}
            </a>
          )}
          <a
            href="/submit-event"
            className="rounded-[0.625rem] rounded-br-[1.375rem] bg-ink px-[clamp(0.5625rem,3.2vw,0.9375rem)] pt-3.25 pb-3.5 text-white"
          >
            {texts.submitTitle}
          </a>
        </div>
      </div>
      <p className="px-2 pt-4 pb-6 text-center font-heading text-[clamp(3.125rem,9vw,6rem)]/[0.9] font-black tracking-[-0.01em] text-balance min-[47.5rem]:pb-0">
        {texts.headline}
      </p>
      {/* The drawing is much wider than any screen, which shows its middle. On
          a small phone it is lower, so that the sun isn't cut off. */}
      <img
        src={scene}
        alt=""
        width={4800}
        height={326}
        className="relative block h-[clamp(min(34vw,132px),27vw,350px)] w-full object-cover after:absolute after:inset-0 after:bg-sky"
      />
    </header>
  );
}
