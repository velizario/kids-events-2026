/** Says without colour what is chosen; the page has to say it in another way. */
export function Tick() {
  return <Mark path="M2 9l4 4 8-10" />;
}

/** A small sign in the colour of the text, 16 units wide and high. */
export function Mark({ path }: { path: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-4 shrink-0 fill-none stroke-current stroke-3 [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path d={path} />
    </svg>
  );
}
