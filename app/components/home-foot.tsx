import { accountTexts } from "../texts/accounts-bg";
import { texts } from "../texts/bg";
import { SIDES } from "./page-sides";

const linkStyle = "py-1 underline outline-white";

/** The end of the home page, below the outline of Vitosha. */
export function HomeFoot({ hasAccounts }: { hasAccounts: boolean }) {
  return (
    <>
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        aria-hidden="true"
        // One pixel lower, so that no line of the page shows below it.
        className="-mb-px block h-[clamp(50px,9vw,120px)] w-full shrink-0 fill-footer"
      >
        <path d="M0 120V92c120-6 190-34 300-44 70-6 100 12 160 2 90-15 130-48 220-46 80 2 110 34 190 46 110 17 200 12 330 40v30z" />
      </svg>
      <footer className={`bg-footer pt-5.5 pb-10 text-white ${SIDES}`}>
        <p className="font-heading text-[1.6875rem]/none font-black min-[47.5rem]:text-[2.0625rem]/none">
          {texts.siteName}
        </p>
        <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
          <a href="/terms" className={linkStyle}>
            {texts.toTerms}
          </a>
          <a href="/privacy" className={linkStyle}>
            {texts.toPrivacy}
          </a>
          {/* On a wide screen it is at the top. */}
          {hasAccounts && (
            <a
              href="/my-events"
              className={`${linkStyle} min-[47.5rem]:hidden`}
            >
              {accountTexts.forOrganisers}
            </a>
          )}
        </p>
      </footer>
    </>
  );
}
