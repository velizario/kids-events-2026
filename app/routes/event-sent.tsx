import { Link } from "react-router";

import { MAIN_BUTTON, OTHER_BUTTON } from "../components/buttons";
import { Confirmation } from "../components/confirmation";
import balloons from "../drawings/festival-balloons.svg";
import { emailSettings } from "../lib/email-settings.server";
import { useHeadingFocus } from "../lib/use-focus";
import { useHasAccounts } from "../lib/use-has-accounts";
import { accountTexts } from "../texts/accounts-bg";
import { texts } from "../texts/bg";
import type { Route } from "./+types/event-sent";

export { ErrorPage as ErrorBoundary } from "./error-page";

export function loader() {
  return { sendsEmails: emailSettings() !== null };
}

/**
 * In the browser, so that a lost connection doesn't end on the error page: the
 * event was received by then.
 */
export async function clientLoader({
  serverLoader,
}: Route.ClientLoaderArgs): Promise<{ sendsEmails: boolean }> {
  try {
    return await serverLoader();
  } catch {
    return { sendsEmails: false };
  }
}

/**
 * Where a sender goes after sending an event. It knows nothing about the event,
 * so it can be reloaded or opened by anyone.
 */
export default function EventSent({ loaderData }: Route.ComponentProps) {
  const titleRef = useHeadingFocus();
  const hasAccounts = useHasAccounts();

  return (
    <>
      <title>{`${texts.sentTitle} | ${texts.siteName}`}</title>
      <Confirmation
        drawing={balloons}
        heading={texts.sentTitle}
        headingRef={titleRef}
        waysOn={
          <>
            <Link to="/submit-event" className={MAIN_BUTTON}>
              {texts.sendAnother}
            </Link>
            <Link to="/" className={OTHER_BUTTON}>
              {texts.backToList}
            </Link>
            {hasAccounts && (
              <a href="/my-events" className="w-fit py-2 underline">
                {accountTexts.myEventsTitle}
              </a>
            )}
          </>
        }
      >
        <p className="mt-2">{texts.sentDetails}</p>
        {loaderData.sendsEmails && (
          <p className="mt-2">{texts.resultByEmail}</p>
        )}
      </Confirmation>
    </>
  );
}
