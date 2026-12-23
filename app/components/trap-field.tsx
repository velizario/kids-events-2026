import { useState } from "react";

import type { SubmissionForm } from "../domain/submission";
import { TRAP_FIELD } from "../domain/submission-fields";
import { texts } from "../texts/bg";

/**
 * A field for programs that fill in everything. People don't see it, and the
 * attributes ask browsers and password managers to leave it alone.
 */
export function TrapField({ form }: { form: SubmissionForm }) {
  // Each answer brings a new form, and with it a new and empty field. The old
  // one would keep what is in it, and a person whose browser filled it in could
  // never send anything.
  const [last, setLast] = useState({ form, count: 0 });
  if (form !== last.form) setLast({ form, count: last.count + 1 });

  return (
    <div className="sr-only">
      <label htmlFor="field-trap" aria-hidden="true">
        {texts.trapLabel}
      </label>
      <input
        key={last.count}
        id="field-trap"
        type="text"
        name={TRAP_FIELD}
        defaultValue=""
        tabIndex={-1}
        aria-hidden="true"
        autoComplete="off"
        data-1p-ignore=""
        data-bwignore=""
        data-form-type="other"
        data-lpignore="true"
      />
    </div>
  );
}
