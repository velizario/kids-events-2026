/**
 * Runs an action from the browser. Without an answer, what was typed would be
 * lost on the error page: `keep` gets it and gives the page's answer instead.
 */
export async function sendOrKeep<T, Kept>(
  { request, serverAction }: { request: Request; serverAction: () => Promise<T> },
  keep: (typed: URLSearchParams) => Kept,
): Promise<T | Kept> {
  // Sending uses up the request.
  const sent = request.clone();
  try {
    return await serverAction();
  } catch (error) {
    // What `fetch` throws without an answer. An error of the site is never one
    // online, because React Router hides what it was.
    if (!(error instanceof TypeError)) throw error;
    return keep(new URLSearchParams(await sent.text()));
  }
}
