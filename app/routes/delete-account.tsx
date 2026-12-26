import { data, Form, redirect, useNavigation } from "react-router";

import { MAIN_BUTTON } from "../components/buttons";
import { Notice } from "../components/notice";
import { PageOpening } from "../components/page-opening";
import { pageSides, SHORT_FORM } from "../components/page-sides";
import { NOTICE_ID } from "../domain/element-ids";
import type { AccountNotice } from "../domain/sign-in";
import { requireAccounts } from "../lib/accounts-setting.server";
import { deleteAccount } from "../lib/organiser-account.server";
import {
  requireOrganiser,
  withOrganiser,
} from "../lib/organiser-session.server";
import { sendOrKeep } from "../lib/send-or-keep";
import { useFocusAfterAnswer } from "../lib/use-focus";
import {
  accountNotices,
  accountTexts,
  formatSignedInAs,
} from "../texts/accounts-bg";
import { texts } from "../texts/bg";
import type { Route } from "./+types/delete-account";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

export function loader({ context }: Route.LoaderArgs) {
  requireAccounts();
  return { email: requireOrganiser(context).organiser.email };
}

export async function action({ request, context }: Route.ActionArgs) {
  requireAccounts();
  const { organiser, session } = requireOrganiser(context);
  switch (await deleteAccount(request, organiser)) {
    case "deleted":
      session.end();
      return redirect("/delete-account/done", 303);
    case "signedOut":
      session.end();
      return redirect("/sign-in", 303);
    case "failed":
      return notDeleted("notDeleted");
  }
}

/** In the browser, so that a lost connection doesn't end on the error page. */
export function clientAction(args: Route.ClientActionArgs) {
  return sendOrKeep(args, () => notDeleted("noAnswer"));
}

function notDeleted(notice: AccountNotice) {
  return data({ notice }, { status: 503 });
}

export default function DeleteAccount({
  loaderData: { email },
  actionData,
}: Route.ComponentProps) {
  const waiting = useNavigation().state !== "idle";
  const notice = actionData?.notice;
  useFocusAfterAnswer(actionData, NOTICE_ID);
  const title = `${accountTexts.deleteTitle} | ${texts.siteName}`;

  return (
    <main className="wrap-anywhere">
      <title>{notice ? `${texts.tryAgain}: ${title}` : title}</title>
      <PageOpening heading={accountTexts.deleteTitle} isWide>
        <p>{formatSignedInAs(email)}</p>
      </PageOpening>
      <div className={`py-6 ${pageSides(true)}`}>
        <div className={SHORT_FORM}>
          {notice && (
            <div className="mb-5">
              <Notice autoFocus>{accountNotices[notice]}</Notice>
            </div>
          )}
          <p className="rounded-2xl bg-tile-sun p-4">
            {accountTexts.deleteWhatGoes}{" "}
            <strong>{accountTexts.deleteIsFinal}</strong>
          </p>
          <p className="mt-4">{accountTexts.deleteWhatStays}</p>
          <Form method="post" className="mt-5 grid">
            <button
              type="submit"
              disabled={waiting}
              className={MAIN_BUTTON}
            >
              {accountTexts.deleteAccount}
            </button>
          </Form>
          <a href="/my-events" className="mt-3 inline-block py-2 underline">
            {accountTexts.backToMyEvents}
          </a>
        </div>
      </div>
    </main>
  );
}
