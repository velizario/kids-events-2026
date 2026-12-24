type TextLink = { text: string; href: string };

/** The parts of a text follow each other without anything between them. */
export type TextSection = { heading: string; text: (string | TextLink)[] };

export const mailLink = (address: string): TextLink => ({
  text: address,
  href: `mailto:${address}`,
});
