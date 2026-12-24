// Dots only between other characters. What is left out ends an address, or has
// a meaning of its own in a list of them.
const NAME_PART = String.raw`[^\s\p{Cc}\p{Cf}@<>()\[\]\\",;:.]+`;
const HOST_PART = String.raw`[\p{L}\p{M}\p{N}]+(?:-+[\p{L}\p{M}\p{N}]+)*`;

const ADDRESS = new RegExp(
  String.raw`^${NAME_PART}(?:\.${NAME_PART})*@${HOST_PART}(?:\.${HOST_PART})+$`,
  "u",
);

/**
 * Whether an email can be sent to this text: one address, without a name. It is
 * the rule for senders of events and for the site's own settings. The database
 * accepts more in `submit_event()`.
 */
export function isEmailAddress(text: string): boolean {
  return ADDRESS.test(text);
}
