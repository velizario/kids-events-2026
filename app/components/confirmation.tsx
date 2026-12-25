import type { ReactNode, Ref } from "react";

import { CARD_CORNERS } from "./event-card";

/** What a sender sees once something was received, and where to go next. */
export function Confirmation({
  drawing,
  heading,
  headingRef,
  children,
  waysOn,
}: {
  /** The address of the drawing, which is decoration. */
  drawing: string;
  heading: string;
  /** For moving the focus to the heading. */
  headingRef: Ref<HTMLHeadingElement>;
  children: ReactNode;
  /** Links, the most useful one first. */
  waysOn: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-xl p-6">
      <div className={`bg-card-green p-3.25 pb-7 ${CARD_CORNERS}`}>
        <img
          src={drawing}
          alt=""
          width={160}
          height={100}
          className="w-full rounded-[0.8125rem] rounded-br-[3.875rem]"
        />
        <div className="px-1.75 pt-4">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-[2.5rem] outline-hidden"
          >
            {heading}
          </h1>
          {children}
        </div>
      </div>
      <div className="mt-6 grid gap-3">{waysOn}</div>
    </main>
  );
}
