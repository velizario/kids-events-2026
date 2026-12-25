import type { MouseEvent, SubmitEvent } from "react";
import { useNavigate } from "react-router";

import {
  listHref,
  NO_FILTERS,
  parseFilters,
  type Shortcut,
  SHORTCUTS,
} from "../domain/event-filters";
import { opensHere } from "./opened-from-list";
import { forgetList } from "./saved-list";

/**
 * Applies, replaces and clears filters without opening the page again. The list
 * is always a new one: one kept from before would open where it was left.
 */
export function useFilterChanges() {
  const navigate = useNavigate();

  function applyFilters(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const query = new URLSearchParams();
    for (const [name, value] of new FormData(form)) {
      query.append(name, String(value));
    }
    const address = listHref(parseFilters(query) ?? NO_FILTERS);

    // For the same choice the panel isn't made anew, so it is closed here.
    form.closest("details")?.removeAttribute("open");
    forgetList(address);
    void navigate(address);
  }

  /** For the link to all events, which does the rest itself. */
  function clearFilters() {
    forgetList(listHref(NO_FILTERS));
  }

  /** For the link of a shortcut beside the panel, which does the rest itself. */
  function followShortcut(
    click: MouseEvent<HTMLAnchorElement>,
    shortcut: Shortcut,
  ) {
    if (!opensHere(click)) return;
    const link = click.currentTarget;
    // For the same choice neither the panel nor the link is made anew. So the
    // panel is closed here, and the link gives up the focus: the new list then
    // gives it to its heading. Another link keeps it while its list loads.
    link.parentElement?.querySelector("details")?.removeAttribute("open");
    if (link.getAttribute("aria-current")) link.blur();
    forgetList(listHref(SHORTCUTS[shortcut]));
  }

  return { applyFilters, clearFilters, followShortcut };
}
