import { Form } from "react-router";

import { NOTICE_ID } from "../domain/element-ids";
import type { SignInStep } from "../domain/sign-in";
import {
  accountNotices,
  accountTexts,
  formatCodeSent,
} from "../texts/accounts-bg";
import { fieldMistakes, texts } from "../texts/bg";
import { MAIN_BUTTON, OTHER_BUTTON } from "./buttons";
import { FormField } from "./form-field";
import { Notice } from "./notice";
import { PageOpening } from "./page-opening";
import { pageSides, SHORT_FORM } from "./page-sides";

const HEADING_ID = "sign-in-heading";
const EMAIL_ID = "email";

/** The ID of what gets the focus after an answer. */
export function signInFocus(step: SignInStep | undefined): string | null {
  if (!step) return null;
  if (step.mistake) return EMAIL_ID;
  return step.notice ? NOTICE_ID : HEADING_ID;
}

/** Asks for the address, and then for the code that was sent to it. */
export function SignInView({
  step,
  waiting,
}: {
  /** What came of the last request. Without one, the page was just opened. */
  step: SignInStep | undefined;
  /** An answer is on its way, so nothing can be sent again. */
  waiting: boolean;
}) {
  const asksForCode = step?.name === "code";
  const focusId = signInFocus(step);

  return (
    <main className="wrap-anywhere">
      <PageOpening
        heading={asksForCode ? accountTexts.codeTitle : accountTexts.signInTitle}
        headingId={HEADING_ID}
        autoFocus={focusId === HEADING_ID}
        hasStar
        isWide
      >
        {asksForCode ? (
          !step.notice && <p>{formatCodeSent(step.email)}</p>
        ) : (
          <>
            <p>{accountTexts.signInIntro}</p>
            <p className="mt-2">{accountTexts.signInNewAccount}</p>
          </>
        )}
      </PageOpening>
      <div className={`py-6 ${pageSides(true)}`}>
        <div className={SHORT_FORM}>
          {step?.notice && (
            <div className="mb-5">
              <Notice autoFocus={focusId === NOTICE_ID}>
                {accountNotices[step.notice]}
              </Notice>
            </div>
          )}
          {asksForCode ? (
            <CodeStep step={step} waiting={waiting} />
          ) : (
            <EmailStep step={step} focusId={focusId} waiting={waiting} />
          )}
        </div>
      </div>
    </main>
  );
}

function EmailStep({
  step,
  focusId,
  waiting,
}: {
  step: SignInStep | undefined;
  focusId: string | null;
  waiting: boolean;
}) {
  return (
    <>
      <Form method="post" noValidate className="grid gap-5">
        <FormField
          id={EMAIL_ID}
          label={accountTexts.email}
          required
          withStar
          mistake={step?.mistake && fieldMistakes.contactEmail[step.mistake]}
        >
          {(control) => (
            <input
              {...control}
              name="email"
              type="email"
              autoComplete="email"
              autoFocus={focusId === EMAIL_ID}
              defaultValue={step?.email}
            />
          )}
        </FormField>
        <button
          type="submit"
          name="intent"
          value="send-code"
          disabled={waiting}
          className={MAIN_BUTTON}
        >
          {accountTexts.sendCode}
        </button>
      </Form>
      <p className="mt-4">
        <a href="/privacy" className="inline-block py-2 underline">
          {texts.toPrivacyNotice}
        </a>
      </p>
    </>
  );
}

function CodeStep({ step, waiting }: { step: SignInStep; waiting: boolean }) {
  return (
    <>
      <Form method="post" noValidate className="grid gap-5">
        <input type="hidden" name="email" value={step.email} />
        <FormField
          id="code"
          label={accountTexts.code}
          required
          withStar
          hint={accountTexts.codeHint}
        >
          {(control) => (
            <input
              {...control}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              defaultValue={step.code}
            />
          )}
        </FormField>
        <button
          type="submit"
          name="intent"
          value="sign-in"
          disabled={waiting}
          className={MAIN_BUTTON}
        >
          {accountTexts.signIn}
        </button>
      </Form>
      <p className="mt-6">{accountTexts.noEmailYet}</p>
      <Form method="post" className="mt-3 grid">
        <input type="hidden" name="email" value={step.email} />
        <button
          type="submit"
          name="intent"
          value="send-code"
          disabled={waiting}
          className={OTHER_BUTTON}
        >
          {accountTexts.sendAnotherCode}
        </button>
      </Form>
      <a href="/sign-in" className="mt-3 inline-block py-2 underline">
        {accountTexts.otherEmail}
      </a>
    </>
  );
}
