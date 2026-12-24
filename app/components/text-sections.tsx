import type { TextSection } from "../texts/text-sections";

/** A longer text of the site, such as the privacy notice. */
export function TextSections({ sections }: { sections: TextSection[] }) {
  return sections.map(({ heading, text }) => (
    <section key={heading} className="mt-6">
      <h2 className="text-xl font-bold">{heading}</h2>
      <p className="mt-1">
        {text.map((part, index) =>
          typeof part === "string" ? (
            part
          ) : (
            <a key={index} href={part.href} className="underline">
              {part.text}
            </a>
          ),
        )}
      </p>
    </section>
  ));
}
