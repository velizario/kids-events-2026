// Only ASCII: the email service can't deliver to other letters, and those are
// nearly always typed by mistake. Dots only between other characters. What is
// left out ends an address, or has a meaning of its own in a list of them.
const NAME_PART = String.raw`[A-Za-z0-9!#$%&'*+/=?^_\x60{|}~-]+`;
const HOST_PART = "[A-Za-z0-9]+(?:-+[A-Za-z0-9]+)*";

const ADDRESS = new RegExp(
  // More than 64 characters before the @ can't be delivered.
  String.raw`^(?=[^@]{1,64}@)${NAME_PART}(?:\.${NAME_PART})*@${HOST_PART}(?:\.${HOST_PART})+$`,
);

/**
 * Whether an email can be sent to this text: one address, without a name. It is
 * the rule for senders of events and for the site's own settings. The database
 * accepts more in `submit_event()`.
 */
export function isEmailAddress(text: string): boolean {
  return ADDRESS.test(text);
}

/** Such as a Cyrillic „а“, which looks like the Latin one. */
export function hasOtherLetters(text: string): boolean {
  return /(?![A-Za-z])\p{L}/u.test(text);
}
