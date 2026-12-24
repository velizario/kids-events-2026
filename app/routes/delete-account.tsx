import { data, Form, redirect, useNavigation } from "react-router";

import { Notice, NOTICE_ID } from "../components/notice";
import type { AccountNotice } from "../domain/sign-in";
import { requireAccounts } from "../lib/accounts-setting.server";
import { deleteAccount } from "../lib/organiser-account.server";
import {
  requireOrganiser,
  withOrganiser,
} from "../lib/organiser-session.server";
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
export async function clientAction({ serverAction }: Route.ClientActionArgs) {
  try {
    return await serverAction();
  } catch (error) {
    // What `fetch` throws without an answer.
    if (!(error instanceof TypeError)) throw error;
    return notDeleted("noAnswer");
  }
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
    <main className="mx-auto max-w-xl p-6 wrap-anywhere">
      <title>{notice ? `${texts.tryAgain}: ${title}` : title}</title>
      <h1 className="text-3xl font-bold">{accountTexts.deleteTitle}</h1>
      {notice && (
        <div className="mt-4">
          <Notice autoFocus>{accountNotices[notice]}</Notice>
        </div>
      )}
      <p className="mt-2">{formatSignedInAs(email)}</p>
      <p className="mt-2">{accountTexts.deleteWhatGoes}</p>
      <p className="mt-2">{accountTexts.deleteWhatStays}</p>
      <Form method="post" className="mt-6 grid">
        <button
          type="submit"
          disabled={waiting}
          className="rounded-2xl bg-action px-4 py-3 text-center font-bold text-white disabled:opacity-60"
        >
          {accountTexts.deleteAccount}
        </button>
      </Form>
      <a href="/my-events" className="mt-3 inline-block py-2 underline">
        {accountTexts.backToMyEvents}
      </a>
    </main>
  );
}
