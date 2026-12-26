import type { ReactNode } from "react";

/** Parts below each other. A line divides each from the one above. */
export const PARTS = "grid grid-cols-1 content-start gap-5.5";

/** On a wide screen two stand side by side, and need no line between them. */
export const PARTS_BESIDE =
  "min-[68rem]:grid-cols-2 min-[68rem]:gap-x-14 min-[68rem]:[&>section]:border-t-0 min-[68rem]:[&>section]:pt-1";

/** A part of a page: a heading and what belongs to it. Stands in `PARTS`. */
export function Part({
  id,
  heading,
  details,
  amount = 0,
  children,
}: {
  /** Links can lead to it. */
  id: string;
  heading: string;
  /** What it is about, below the heading. */
  details?: string;
  /** How much waits here. Without anything there is no number. */
  amount?: number;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="min-w-0 border-t border-ink/25 pt-5.5 first:border-t-0 first:pt-1"
    >
      <h2 id={headingId} className="text-[1.875rem]">
        {heading}
        {amount > 0 && (
          <>
            {" "}
            <span className="ml-1 inline-grid h-8.5 min-w-8.5 place-items-center rounded-[0.5625rem] rounded-br-2xl bg-action px-2 align-[3px] text-[1.375rem]/none text-white">
              {amount}
            </span>
          </>
        )}
      </h2>
      {details && <p className="mt-1">{details}</p>}
      {children}
    </section>
  );
}
