import type { SubmitEvent } from "react";
import { useNavigate } from "react-router";

import { listHref, NO_FILTERS, parseFilters } from "../domain/event-filters";
import { forgetList } from "./saved-list";

/**
 * Applies and clears filters without opening the page again. Either way the
 * list is a new one: one kept from before would open where it was left.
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

  return { applyFilters, clearFilters };
}
