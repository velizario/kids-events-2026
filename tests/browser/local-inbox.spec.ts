import { LOCAL_API_KEY } from "../../scripts/local-inbox";
import { expect, test } from "./app-test";

const RAN = "https://example.test/ran";
const HARMLESS = "https://example.test/harmless";

// Tracing tries to run a script in the email's frame, which is an error too.
test.use({ allowedError: "Content Security Policy", trace: "off" });

test("code in a link of an email runs nothing, and other links work", async ({
  context,
  page,
}) => {
  const asked: string[] = [];
  await context.route("https://example.test/**", async (route) => {
    asked.push(route.request().url());
    await route.fulfill({ body: "x" });
  });
  const code = `new Image().src='${RAN}'`;
  const posted = await page.request.post("/__inbox/emails", {
    headers: { Authorization: `Bearer ${LOCAL_API_KEY}` },
    data: {
      from: "a@example.test",
      to: "b@example.test",
      subject: "Връзки",
      html: `<a href="javascript:${code}">Код</a>
        <a href="javascript:${code}" target="_self">Код тук</a>
        <a href="javascript:${code}" target="other">Код в раздел</a>
        <a href="javascript:${code}" rel="opener">Код с връзка назад</a>
        <a href="${HARMLESS}">Връзка</a>`,
    },
  });
  expect(posted.ok()).toBe(true);
  await page.goto("/__inbox");
  await page.getByText("Връзки").click();
  const email = page.frameLocator("iframe");

  await email.getByRole("link", { name: "Код", exact: true }).click();
  await email.getByRole("link", { name: "Код тук" }).click();
  // These two ask for a tab that knows the page that opened it.
  await email.getByRole("link", { name: "Код в раздел" }).click();
  await email.getByRole("link", { name: "Код с връзка назад" }).click();
  // By the time this one is there, the code would have run.
  await email.getByRole("link", { name: "Връзка", exact: true }).click();

  await expect.poll(() => asked).toContain(HARMLESS);
  expect(asked).not.toContain(RAN);
});
