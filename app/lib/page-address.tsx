import { useRouteLoaderData } from "react-router";

import type { loader } from "../root";

/**
 * Tells search engines and shared links the one address of a public page, also
 * when it was opened with something added. React puts it into the head.
 */
export function PageAddress({ path }: { path: string }) {
  const origin = useRouteLoaderData<typeof loader>("root")?.origin;
  if (!origin) return null;
  const address = new URL(path, origin).href;
  return (
    <>
      <link rel="canonical" href={address} />
      <meta property="og:url" content={address} />
    </>
  );
}
