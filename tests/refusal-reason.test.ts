import { expect, test } from "vitest";

import { parseReason } from "../app/domain/review";

const accepted = (reason: string) => ({ reason, mistake: null });
const refused = (mistake: string) => ({ reason: null, mistake });

test("the space around a reason goes, and its lines end with LF", () => {
  expect(parseReason(" \u00a0Първо.\r\nВторо.\r\n ")).toEqual(
    accepted("Първо.\nВторо."),
  );
});

test.each(["", " \r\n\t", "\u200b"])(
  "nothing visible is no reason: %j",
  (typed) => {
    expect(parseReason(typed)).toEqual(accepted(""));
  },
);

test("500 characters are accepted, counted as the database counts", () => {
  for (const longest of ["ж".repeat(500), "🎭".repeat(500)]) {
    expect(parseReason(` ${longest}\r\n`)).toEqual(accepted(longest));
    expect(parseReason(`${longest}ж`)).toEqual(refused("tooLong"));
  }
  expect(parseReason("а\r\n".repeat(250) + "б")).toEqual(refused("tooLong"));
  expect(parseReason("а\r\n".repeat(249) + "бв").mistake).toBeNull();
});

test.each(["\0", "Защо\0", "Защо \ud83c", "\udfad защо"])(
  "a character that the database can't store is refused: %j",
  (typed) => {
    expect(parseReason(typed)).toEqual(refused("unreadable"));
  },
);
