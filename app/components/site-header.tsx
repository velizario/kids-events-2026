import { texts } from "../texts/bg";

/**
 * The site's name, which leads home. A plain link that opens the page anew:
 * then the list is at its start and not where the visitor left it.
 */
export function SiteHeader() {
  return (
    <header className="bg-sky">
      <div className="mx-auto max-w-xl px-6">
        <a
          href="/"
          // Its outline is inside, because the link reaches the edge of the screen.
          className="-mx-2 inline-block px-2 py-2 font-heading text-[1.75rem]/7 font-black text-action -outline-offset-3"
        >
          {texts.siteName}
        </a>
      </div>
    </header>
  );
}
