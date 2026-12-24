import { expect, test } from "vitest";

import { secureAddress } from "../app/domain/secure-address";

test.each([
  ["http://example.org/", "https://example.org/"],
  [
    "http://example.org/events/1?day=sat&day=sun",
    "https://example.org/events/1?day=sat&day=sun",
  ],
])("%s leads to the encrypted address", (address, secure) => {
  expect(secureAddress(address)).toBe(secure);
});

test.each([
  "https://example.org/",
  // On the own computer, also from a phone at home.
  "http://localhost:5173/",
  "http://127.0.0.1:5173/",
  "http://192.168.1.7:5173/",
  "http://[::1]:5173/",
])("%s stays", (address) => {
  expect(secureAddress(address)).toBeNull();
});
