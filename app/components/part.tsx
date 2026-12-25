import type { ReactNode } from "react";

/** A part of a page: a line, a heading and what belongs to it. */
export function Part({
  id,
  heading,
  details,
  isOnAdminPage = false,
  children,
}: {
  id: string;
  heading: string;
  /** What it is about, below the heading. */
  details?: string;
  /** Those stand further apart, and a link can lead to them. */
  isOnAdminPage?: boolean;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section
      id={isOnAdminPage ? id : undefined}
      aria-labelledby={headingId}
      className={`${isOnAdminPage ? "mt-8 " : ""}min-w-0 border-t-2 border-line pt-4`}
    >
      <h2 id={headingId} className="text-xl font-bold">
        {heading}
      </h2>
      {details && <p className="mt-1">{details}</p>}
      {children}
    </section>
  );
}
