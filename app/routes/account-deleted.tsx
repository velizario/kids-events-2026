import { requireAccounts } from "../lib/accounts-setting.server";
import { useHeadingFocus } from "../lib/use-focus";
import { accountTexts } from "../texts/accounts-bg";
import { texts } from "../texts/bg";

export { ErrorPage as ErrorBoundary } from "./error-page";

export function loader() {
  requireAccounts();
  return null;
}

/** Knows nothing about the account, so anyone can open or reload it. */
export default function AccountDeleted() {
  const headingRef = useHeadingFocus();

  return (
    <main className="mx-auto max-w-xl p-6">
      <title>{`${accountTexts.deletedTitle} | ${texts.siteName}`}</title>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-3xl font-bold outline-hidden"
      >
        {accountTexts.deletedTitle}
      </h1>
      <p className="mt-2">{accountTexts.deletedDetails}</p>
      <a href="/" className="mt-4 inline-block py-2 underline">
        {texts.backToList}
      </a>
    </main>
  );
}
