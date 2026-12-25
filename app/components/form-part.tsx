import type { ReactNode } from "react";

/** On a wide screen the names of the parts stand left of their fields. */
export const PART_COLUMNS =
  "min-[68rem]:grid min-[68rem]:grid-cols-[18.75rem_37.5rem] min-[68rem]:gap-x-8";

/** A numbered part of a long form. A line divides it from the one above. */
export function FormPart({
  number,
  heading,
  hint,
  children,
}: {
  number: number;
  heading: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`border-ink/25 py-7 not-first-of-type:border-t min-[68rem]:py-9 ${PART_COLUMNS}`}
    >
      <div className="mb-3.5 min-[68rem]:mb-0">
        <div className="flex gap-2.75">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-[0.5625rem] rounded-br-2xl bg-action font-heading text-[1.375rem]/none font-black text-white"
          >
            {number}
          </span>
          <h2 className="min-w-0 pt-0.5 text-2xl min-[68rem]:pt-0 min-[68rem]:text-[2.25rem]">
            {heading}
          </h2>
        </div>
        {hint && <p className="mt-2 text-muted">{hint}</p>}
      </div>
      <div className="grid grid-cols-1 gap-4.5">{children}</div>
    </section>
  );
}
