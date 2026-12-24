import { parse } from "node-html-parser";

/** Goes through the site as a browser without scripts, and keeps its cookies. */
export function startBrowser(siteUrl: string) {
  const cookies = new Map<string, string>();

  async function ask(path: string, options: RequestInit = {}) {
    const response = await fetch(new URL(path, siteUrl), {
      redirect: "manual",
      ...options,
      headers: {
        ...(cookies.size > 0 && {
          Cookie: [...cookies].map((pair) => pair.join("=")).join("; "),
        }),
        ...options.headers,
      },
    });
    const set = response.headers.getSetCookie();
    for (const line of set) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!;
      if (/max-age=0/i.test(line)) cookies.delete(name);
      else cookies.set(name, value);
    }
    const html = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      location: response.headers.get("location"),
      setCookies: set,
      html,
      page: parse(html),
    };
  }

  return {
    cookies,
    open: (path: string) => ask(path),
    send: (
      path: string,
      fields: Record<string, string>,
      headers: Record<string, string> = {},
    ) =>
      ask(path, {
        method: "POST",
        body: new URLSearchParams(fields),
        headers: { Origin: new URL(siteUrl).origin, ...headers },
      }),
  };
}

export type Browser = ReturnType<typeof startBrowser>;

/** Signs in through the pages, with the code that the stand-in made. */
export async function signIn(
  browser: Browser,
  accounts: { codeFor(email: string): string | undefined },
  email: string,
) {
  await browser.send("/sign-in", { intent: "send-code", email });
  return browser.send("/sign-in", {
    intent: "sign-in",
    email,
    code: accounts.codeFor(email) ?? "",
  });
}
