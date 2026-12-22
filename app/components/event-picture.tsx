import type { EventCategory } from "../domain/event-card";

const pictures: Record<EventCategory, { emoji: string; colour: string }> = {
  theatre: { emoji: "🎭", colour: "bg-tile-sun" },
  workshop: { emoji: "🎨", colour: "bg-tile-peach" },
  concert: { emoji: "🎻", colour: "bg-tile-sun" },
  museum: { emoji: "🔭", colour: "bg-tile-blue" },
  festival: { emoji: "🎪", colour: "bg-tile-peach" },
  sport: { emoji: "⚽", colour: "bg-tile-blue" },
  other: { emoji: "⭐", colour: "bg-tile-mint" },
};

/** `size` holds the classes for the height and the size of the symbol. */
export function EventPicture({
  category,
  size,
}: {
  category: EventCategory;
  size: string;
}) {
  const picture = pictures[category];

  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center ${size} ${picture.colour}`}
    >
      {picture.emoji}
    </div>
  );
}
