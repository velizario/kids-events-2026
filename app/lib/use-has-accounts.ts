import { useRouteLoaderData } from "react-router";

import type { loader } from "../root";

/** Whether organisers can sign in on this site, so that links to it make sense. */
export function useHasAccounts(): boolean {
  return useRouteLoaderData<typeof loader>("root")?.hasAccounts ?? false;
}
