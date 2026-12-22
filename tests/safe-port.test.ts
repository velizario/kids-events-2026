import { expect, test } from "vitest";

import { BLOCKED_PORTS, safePort } from "./safe-port";

test("a port that fetch refuses is passed over for the next one", async () => {
  const offered = [10080, 6000, 50123];

  expect(await safePort(async () => offered.shift()!)).toBe(50123);
});

test("fetch refuses every port on the list", async () => {
  const reasons = await Promise.all(
    [...BLOCKED_PORTS].map((port) =>
      fetch(`http://127.0.0.1:${port}`).then(
        () => `${port} answered`,
        (error: Error) => (error.cause as Error).message,
      ),
    ),
  );

  expect(new Set(reasons)).toEqual(new Set(["bad port"]));
});
