import { TextSections } from "../components/text-sections";
import { PageAddress } from "../lib/page-address";
import { texts } from "../texts/bg";
import { termsNotice } from "../texts/terms-bg";

export { ErrorPage as ErrorBoundary } from "./error-page";

/** What visitors and organisers can expect, and what the site expects. */
export default function Terms() {
  return (
    <main className="mx-auto max-w-xl p-6 wrap-anywhere">
      <title>{`${termsNotice.title} | ${texts.siteName}`}</title>
      <PageAddress path="/terms" />
      <h1 className="text-3xl font-bold">{termsNotice.title}</h1>
      <p className="mt-2 text-muted">{termsNotice.lastChanged}</p>
      <TextSections sections={termsNotice.sections} />
      <a href="/" className="mt-6 inline-block py-2 underline">
        {texts.backToHome}
      </a>
    </main>
  );
}
