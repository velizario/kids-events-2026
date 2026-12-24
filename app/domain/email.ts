/** An email as plain text and as HTML, which say the same. */
export type Email = { subject: string; text: string; html: string };

/** One paragraph, or a link that is shown as a button and in full. */
type EmailPart = string | { label: string; url: string };

/**
 * Makes an email from parts that may hold anything a person typed: in the HTML
 * it stays text. The subject is always one line.
 */
export function toEmail(subject: string, parts: EmailPart[]): Email {
  const title = oneLine(subject);
  return {
    subject: title,
    text: `${parts
      .map((part) =>
        typeof part === "string" ? part : `${part.label}:\n${part.url}`,
      )
      .join("\n\n")}\n`,
    html: `<!DOCTYPE html>
<html lang="bg">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escape(title)}</title>
</head>
<body style="margin: 0 auto; padding: 16px; max-width: 576px; font-family: sans-serif; font-size: 16px; line-height: 1.5; color: #26324a; background: #ffffff; overflow-wrap: anywhere">
${parts.map(toHtml).join("\n")}
</body>
</html>
`,
  };
}

/**
 * The text on one line and without the characters that turn the direction of
 * what follows, so that it can't pass for more than it is.
 */
export function oneLine(text: string): string {
  return text
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim();
}

function toHtml(part: EmailPart): string {
  if (typeof part === "string") {
    return `<p>${escape(part).replaceAll("\n", "<br>")}</p>`;
  }
  const url = escape(part.url);
  return `<p><a href="${url}" style="display: inline-block; padding: 12px 16px; border-radius: 16px; font-weight: bold; text-decoration: none; color: #ffffff; background: #c8452d">${escape(part.label)}</a></p>
<p><a href="${url}" style="color: #26324a">${url}</a></p>`;
}

const ESCAPED: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ESCAPED[character]);
}
