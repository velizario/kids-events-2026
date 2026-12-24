// What an organiser types to sign in, and what the page answers.
import { hasOtherLetters, isEmailAddress } from "./email-address";

export type EmailMistake = "missing" | "invalid" | "notLatin";

export type SignInNotice =
  | "notAccepted"
  | "askedTooOften"
  | "codeNotSent"
  | "wrongCode"
  | "triedTooOften"
  | "codeNotChecked"
  | "noAnswer";

/** Why an account may not have been deleted. */
export type AccountNotice = "notDeleted" | "noAnswer";

/** What the page shows after a request. Without one it asks for the address. */
export type SignInStep = {
  name: "email" | "code";
  /** As typed, or the address to which the code was sent. */
  email: string;
  /** As typed, after a try that says nothing about the code. */
  code: string;
  mistake: EmailMistake | null;
  notice: SignInNotice | null;
};

export function parseEmail(
  typed: string,
): { email: string; mistake: null } | { email: null; mistake: EmailMistake } {
  const email = typed.trim();
  if (email === "") return { email: null, mistake: "missing" };
  if (isEmailAddress(email)) return { email, mistake: null };
  return {
    email: null,
    mistake: hasOtherLetters(email) ? "notLatin" : "invalid",
  };
}

/**
 * The digits, also if they were typed in groups. How many there are is a setting
 * at Supabase, which allows 6 to 10. Null if it can't be a code.
 */
export function parseCode(typed: string): string | null {
  const code = typed.replace(/[\s-]/g, "");
  return /^\d{6,10}$/.test(code) ? code : null;
}
