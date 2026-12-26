import { NOTICE_ID } from "../domain/element-ids";

/** Why something didn't work, and what to do. */
export function Notice({
  children,
  autoFocus,
}: {
  children: string;
  autoFocus: boolean;
}) {
  return (
    <section
      id={NOTICE_ID}
      tabIndex={-1}
      autoFocus={autoFocus}
      aria-labelledby="notice-text"
      className="rounded-2xl border-2 border-action bg-white p-4"
    >
      <p id="notice-text" className="font-bold">
        {children}
      </p>
    </section>
  );
}
