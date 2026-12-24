import { expect, test } from "vitest";

import { isEmailAddress } from "../app/domain/email-address";

test.each([
  "sender@example.test",
  "sender+events@example.test",
  "first.middle.last@example.test",
  "first-last_1@example.test",
  "2027@example.test",
  "Sender@Example.TEST",
  "sender@mail.sub-domain.example.test",
  "sender@123.example.test",
  "sender@example.photography",
  "sender@xn--e1afmkfd.xn--90ae",
  "o'sender@example.test",
  "a@b.c",
  `${"a".repeat(64)}@example.test`,
])("%s is an address", (text) => {
  expect(isEmailAddress(text)).toBe(true);
});

test.each([
  ["a comma", "a,b@example.test"],
  ["a comma after the @", "sender@example,test.test"],
  ["a semicolon", "a;b@example.test"],
  ["a colon", "mailto:sender@example.test"],
  ["brackets", "<sender@example.test>"],
  ["a comment", "sender(me)@example.test"],
  ["square brackets", "[sender]@example.test"],
  ["quotes", '"sender"@example.test'],
  ["a backslash", "sen\\der@example.test"],
  ["a name", "Sender <sender@example.test>"],
  ["two addresses", "a@example.test,b@example.test"],
  ["a space", "sen der@example.test"],
  ["a line break at the end", "sender@example.test\n"],
  ["an invisible character", "sender@exam\u200Bple.test"],
  ["a dot at the start", ".sender@example.test"],
  ["a dot before the @", "sender.@example.test"],
  ["two dots before the @", "first..last@example.test"],
  ["two dots after the @", "sender@example..test"],
  ["a dot after the @", "sender@.example.test"],
  ["a dot at the end", "sender@example.test."],
  ["a hyphen after the @", "sender@-example.test"],
  ["a hyphen before a dot", "sender@example-.test"],
  ["a slash after the @", "sender@example.test/page"],
  ["a Cyrillic letter that looks Latin", "\u0430nna@example.test"],
  ["such a letter after the @", "sender@ex\u0430mple.test"],
  ["an accent", "josé@example.test"],
  ["other digits", "sender\u0661@example.test"],
  ["65 characters before the @", `${"a".repeat(65)}@example.test`],
  ["no ending", "sender@example"],
  ["no @", "sender.example.test"],
  ["two @", "sender@@example.test"],
  ["nothing before the @", "@example.test"],
  ["nothing", ""],
])("with %s it isn't an address: %j", (_what, text) => {
  expect(isEmailAddress(text)).toBe(false);
});
