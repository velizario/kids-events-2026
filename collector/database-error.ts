import type { PostgrestError } from "@supabase/supabase-js";

/** Why a call to our database failed, on one line for the log. */
export function reasonOf(error: PostgrestError, status: number): string {
  if (error.code) return `${error.message} (${error.code})`;
  if (status > 0) {
    // Not from the database itself, so it can be anything.
    const answer = error.message ?? JSON.stringify(error);
    return `HTTP ${status}: ${answer.replace(/\s+/g, " ")}`;
  }
  // No answer came, and only the details say why.
  const cause = /Caused by: .*/.exec(error.details)?.[0];
  return cause ? `${error.message} (${cause})` : error.message;
}
