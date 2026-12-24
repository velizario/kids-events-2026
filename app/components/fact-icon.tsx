const drawings = {
  /** Head and shoulders, for the ages. */
  person: (
    <>
      <circle cx="8" cy="5" r="3" />
      <path d="M2.5 15c0-7 11-7 11 0" />
    </>
  ),
  /** A pin on a map, for the area. */
  place: (
    <>
      <path d="M8 15s5.5-5 5.5-9a5.5 5.5 0 0 0-11 0c0 4 5.5 9 5.5 9z" />
      <circle cx="8" cy="6" r="1.5" />
    </>
  ),
};

/** Decoration beside a text that says the same. */
export function FactIcon({ of }: { of: keyof typeof drawings }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-4 shrink-0 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]"
    >
      {drawings[of]}
    </svg>
  );
}
