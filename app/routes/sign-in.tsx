import { data, redirect, useNavigation } from "react-router";

import { signInFocus, SignInView } from "../components/sign-in";
import { parseAdminPath } from "../domain/admin";
import { parseCode, parseEmail, type SignInStep } from "../domain/sign-in";
import { requireAccounts } from "../lib/accounts-setting.server";
import { readFormFields } from "../lib/form-fields.server";
import {
  organiserSession,
  withOrganiser,
} from "../lib/organiser-session.server";
import { checkCode, sendCode } from "../lib/sign-in-service.server";
import { useFocusAfterAnswer } from "../lib/use-focus";
import { accountTexts } from "../texts/accounts-bg";
import { texts } from "../texts/bg";
import type { Route } from "./+types/sign-in";

export { ErrorPage as ErrorBoundary } from "./error-page";

export const middleware: Route.MiddlewareFunction[] = [withOrganiser];

/** The admin can come from a link to a page of theirs. */
function whereTo(request: Request): string {
  const next = new URL(request.url).searchParams.get("next");
  return parseAdminPath(next) ?? "/my-events";
}

export function loader({ request, context }: Route.LoaderArgs) {
  requireAccounts();
  if (context.get(organiserSession).organiser) throw redirect(whereTo(request));
  return null;
}

export async function action({ request, context }: Route.ActionArgs) {
  requireAccounts();
  const fields = await readFormFields(request);
  // Only an address can make the request so large.
  if (!fields) {
    return answer(422, { name: "email", email: "", mistake: "invalid" });
  }

  const typed = fields.get("email") ?? "";
  const { email, mistake } = parseEmail(typed);
  if (mistake) return answer(422, { name: "email", email: typed, mistake });
  if (fields.get("intent") !== "sign-in") return askForCode(request, email);

  const code = fields.get("code") ?? "";
  const digits = parseCode(code);
  const outcome = digits ? await checkCode(request, email, digits) : "wrong";
  const step = { name: "code", email } as const;
  switch (outcome) {
    case "wrong":
      return answer(422, { ...step, notice: "wrongCode" });
    case "tooMany":
      return answer(429, { ...step, code, notice: "triedTooOften" });
    case "failed":
      return answer(503, { ...step, code, notice: "codeNotChecked" });
    default:
      context.get(organiserSession).start(outcome);
      return redirect(whereTo(request), 303);
  }
}

async function askForCode(request: Request, email: string) {
  switch (await sendCode(request, email)) {
    case "sent":
      return answer(200, { name: "code", email });
    case "tooMany":
      // An earlier code may have arrived.
      return answer(429, { name: "code", email, notice: "askedTooOften" });
    case "notAccepted":
      return answer(422, { name: "email", email, notice: "notAccepted" });
    case "failed":
      return answer(503, { name: "email", email, notice: "codeNotSent" });
  }
}

/** In the browser, so that a lost connection doesn't end on the error page. */
export async function clientAction({
  request,
  serverAction,
}: Route.ClientActionArgs) {
  // Sending uses up the request.
  const sent = request.clone();
  try {
    return await serverAction();
  } catch (error) {
    // What `fetch` throws without an answer.
    if (!(error instanceof TypeError)) throw error;
    const fields = new URLSearchParams(await sent.text());
    return answer(503, {
      name: fields.get("intent") === "sign-in" ? "code" : "email",
      email: fields.get("email") ?? "",
      code: fields.get("code") ?? "",
      notice: "noAnswer",
    });
  }
}

function answer(
  status: number,
  step: Pick<SignInStep, "name" | "email"> & Partial<SignInStep>,
) {
  const complete: SignInStep = {
    code: "",
    mistake: null,
    notice: null,
    ...step,
  };
  return data(complete, { status });
}

function pageTitle(step: SignInStep | undefined): string {
  const title = `${step?.name === "code" ? accountTexts.codeTitle : accountTexts.signInTitle} | ${texts.siteName}`;
  if (step?.mistake) return `${texts.mistakesTitle}: ${title}`;
  return step?.notice ? `${texts.tryAgain}: ${title}` : title;
}

export default function SignIn({ actionData }: Route.ComponentProps) {
  const waiting = useNavigation().state !== "idle";
  useFocusAfterAnswer(actionData, signInFocus(actionData));

  return (
    <>
      <title>{pageTitle(actionData)}</title>
      <SignInView step={actionData} waiting={waiting} />
    </>
  );
}
