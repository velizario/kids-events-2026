import type { EventCategory } from "../domain/event-card";
import { drawingNumber } from "../domain/event-drawing";
import concertDrum from "../drawings/concert-drum.svg";
import concertViolin from "../drawings/concert-violin.svg";
import concertXylophone from "../drawings/concert-xylophone.svg";
import festivalBalloons from "../drawings/festival-balloons.svg";
import festivalKite from "../drawings/festival-kite.svg";
import festivalTent from "../drawings/festival-tent.svg";
import museumDinosaur from "../drawings/museum-dinosaur.svg";
import museumPainting from "../drawings/museum-painting.svg";
import museumTelescope from "../drawings/museum-telescope.svg";
import otherMap from "../drawings/other-map.svg";
import otherStar from "../drawings/other-star.svg";
import otherUmbrella from "../drawings/other-umbrella.svg";
import sportBicycle from "../drawings/sport-bicycle.svg";
import sportFootball from "../drawings/sport-football.svg";
import sportSwimming from "../drawings/sport-swimming.svg";
import theatreBear from "../drawings/theatre-bear.svg";
import theatreChild from "../drawings/theatre-child.svg";
import theatreFox from "../drawings/theatre-fox.svg";
import workshopClay from "../drawings/workshop-clay.svg";
import workshopPaint from "../drawings/workshop-paint.svg";
import workshopScissors from "../drawings/workshop-scissors.svg";

/**
 * `colour` is close to the drawing's own background and is there before it, or
 * in its place. Another order or number gives events other drawings.
 */
const drawings: Record<EventCategory, { file: string; colour: string }[]> = {
  theatre: [
    { file: theatreChild, colour: "bg-tile-peach" },
    { file: theatreFox, colour: "bg-tile-mint" },
    { file: theatreBear, colour: "bg-tile-blue" },
  ],
  workshop: [
    { file: workshopPaint, colour: "bg-tile-sun" },
    { file: workshopScissors, colour: "bg-tile-mint" },
    { file: workshopClay, colour: "bg-tile-blue" },
  ],
  concert: [
    { file: concertDrum, colour: "bg-tile-peach" },
    { file: concertViolin, colour: "bg-tile-blue" },
    { file: concertXylophone, colour: "bg-tile-mint" },
  ],
  museum: [
    { file: museumTelescope, colour: "bg-tile-blue" },
    { file: museumDinosaur, colour: "bg-tile-peach" },
    { file: museumPainting, colour: "bg-tile-peach" },
  ],
  festival: [
    { file: festivalTent, colour: "bg-tile-blue" },
    { file: festivalBalloons, colour: "bg-tile-sun" },
    { file: festivalKite, colour: "bg-tile-blue" },
  ],
  sport: [
    { file: sportFootball, colour: "bg-tile-blue" },
    { file: sportBicycle, colour: "bg-tile-peach" },
    { file: sportSwimming, colour: "bg-tile-sun" },
  ],
  other: [
    { file: otherStar, colour: "bg-tile-mint" },
    { file: otherUmbrella, colour: "bg-tile-blue" },
    { file: otherMap, colour: "bg-tile-peach" },
  ],
};

/** `size` holds the classes for the height, and for corners if it has any. */
export function EventPicture({
  category,
  eventId,
  size,
}: {
  category: EventCategory;
  /** A preview of a new event has none yet. */
  eventId: string | undefined;
  size: string;
}) {
  const choice = drawings[category];
  const { file, colour } = choice[drawingNumber(eventId, choice.length)];

  return (
    <div className={`overflow-hidden ${size} ${colour}`}>
      <img
        src={file}
        alt=""
        width={160}
        height={100}
        loading="lazy"
        decoding="async"
        // Only a picture that didn't load has an "after": it covers the browser's
        // sign for that.
        className="relative size-full bg-inherit object-cover after:absolute after:inset-0 after:bg-inherit"
      />
    </div>
  );
}
