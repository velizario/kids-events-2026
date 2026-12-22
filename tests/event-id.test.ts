import { expect, test } from "vitest";

import { isEventId } from "../app/domain/event-id";

test.each([
  "5eed0000-0000-4000-8000-000000000001",
  "0f9a3c1e-7b2d-4e5f-9a8b-c6d7e8f90a1b",
])("%s is accepted", (value) => {
  expect(isEventId(value)).toBe(true);
});

test.each([
  "",
  "1",
  "abc",
  "0F9A3C1E-7B2D-4E5F-9A8B-C6D7E8F90A1B",
  "0f9a3c1e7b2d4e5f9a8bc6d7e8f90a1b",
  "{0f9a3c1e-7b2d-4e5f-9a8b-c6d7e8f90a1b}",
  "0f9a3c1e-7b2d-4e5f-9a8b-c6d7e8f90a1",
  "0f9a3c1e-7b2d-4e5f-9a8b-c6d7e8f90a1bc",
  "0f9a3c1g-7b2d-4e5f-9a8b-c6d7e8f90a1b",
  "0f9a3c1e-7b2d4-e5f-9a8b-c6d7e8f90a1b",
  " 0f9a3c1e-7b2d-4e5f-9a8b-c6d7e8f90a1b",
  "0f9a3c1e-7b2d-4e5f-9a8b-c6d7e8f90a1b\n",
  "٠f9a3c1e-7b2d-4e5f-9a8b-c6d7e8f90a1b",
])("%j is refused", (value) => {
  expect(isEventId(value)).toBe(false);
});
