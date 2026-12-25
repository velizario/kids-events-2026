import { OTHER_BUTTON } from "../components/buttons";
import { Confirmation } from "../components/confirmation";
import map from "../drawings/other-map.svg";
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
    <>
      <title>{`${accountTexts.deletedTitle} | ${texts.siteName}`}</title>
      <Confirmation
        drawing={map}
        heading={accountTexts.deletedTitle}
        headingRef={headingRef}
        waysOn={
          <a href="/" className={OTHER_BUTTON}>
            {texts.backToList}
          </a>
        }
      >
        <p className="mt-2">{accountTexts.deletedDetails}</p>
      </Confirmation>
    </>
  );
}
