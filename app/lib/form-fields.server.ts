/** The longest valid form is far below it, also with encoded letters. */
const MAX_BYTES = 64 * 1024;

/**
 * The fields of a form that was sent, or null if it is too large. What isn't a
 * form at all has none that a page knows.
 */
export async function readFormFields(
  request: Request,
): Promise<URLSearchParams | null> {
  const body = await readBody(request);
  return body === null ? null : new URLSearchParams(body);
}

/** Counts while reading: a request doesn't have to state its size. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES) return null;
  if (!request.body) return "";

  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}
