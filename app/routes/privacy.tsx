import { PageAddress } from "../lib/page-address";
import { useHasAccounts } from "../lib/use-has-accounts";
import { texts } from "../texts/bg";
import {
  accountsSection,
  blockedSection,
  privacyNotice,
} from "../texts/privacy-bg";

export { ErrorPage as ErrorBoundary } from "./error-page";

/** What the site does with personal data. */
export default function Privacy() {
  const { sections } = privacyNotice;
  const shown = useHasAccounts()
    ? sections.flatMap((section, index) =>
        // After what happens to events that are sent.
        index === 1 ? [section, accountsSection, blockedSection] : [section],
      )
    : sections;

  return (
    <main className="mx-auto max-w-xl p-6 wrap-anywhere">
      <title>{`${privacyNotice.title} | ${texts.siteName}`}</title>
      <PageAddress path="/privacy" />
      <h1 className="text-3xl font-bold">{privacyNotice.title}</h1>
      <p className="mt-2 text-muted">{privacyNotice.lastChanged}</p>
      {shown.map(({ heading, text }) => (
        <section key={heading} className="mt-6">
          <h2 className="text-xl font-bold">{heading}</h2>
          <p className="mt-1">
            {text.map((part, index) =>
              typeof part === "string" ? (
                part
              ) : (
                <a key={index} href={part.href} className="underline">
                  {part.text}
                </a>
              ),
            )}
          </p>
        </section>
      ))}
      <a href="/" className="mt-6 inline-block py-2 underline">
        {texts.backToHome}
      </a>
    </main>
  );
}
