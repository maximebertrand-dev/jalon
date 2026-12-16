import { expect, test, type Page } from "@playwright/test";

const stamp = Date.now().toString(36);
const user = { name: "Grace Hopper", email: `grace-${stamp}@example.com`, password: "s3cure-passw0rd!" };
const key = `E${stamp
  .slice(-4)
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, "X")}`;
const shots = process.env.E2E_SCREENSHOTS;

async function snap(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

test.describe.configure({ mode: "serial" });

test("a team plans work and receives Vigie incidents as tickets", async ({ page, request }) => {
  // Sign up (or first-run setup on an empty self-hosted instance)
  await page.goto("/signup");
  await page.getByLabel("Your name").fill(user.name);
  await page.getByLabel(/email/i).fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByLabel("Organization").fill(`Analytical Engines ${stamp}`);
  await page.getByRole("button", { name: /create (account|administrator)/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  // Project
  await page.goto("/projects/new");
  await page.getByLabel("Project name").fill("Engine website");
  await page.getByLabel("Key").fill(key);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${key}$`));

  // Quick-add on the board
  await page.getByRole("region", { name: "To do" }).getByRole("button", { name: "Add ticket" }).click();
  await page.getByPlaceholder("Ticket title, then Enter").fill("Write the launch post");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: /Write the launch post/ })).toBeVisible();

  // Full ticket form
  await page.goto(`/projects/${key}/new`);
  await page.getByLabel("Title").fill("Fix checkout rounding bug");
  await page.getByLabel("Type").selectOption("bug");
  await page.getByLabel("Priority").selectOption("high");
  await page.getByLabel("Description").fill("Totals are off by **one cent**.");
  await page.getByRole("button", { name: "Create ticket" }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${key}/tickets/2$`));
  await expect(page.getByText("one cent")).toBeVisible();

  // Inline edits + comment
  await page.getByLabel("Status").selectOption("in_progress");
  await expect(page.getByText(/changed status from To do to In progress/)).toBeVisible();
  await page.getByLabel("Comment").fill("On it — PR coming today.");
  await page.getByRole("button", { name: "Comment" }).click();
  await expect(page.getByText("On it — PR coming today.")).toBeVisible();
  await snap(page, "03-ticket");

  // Sprint
  await page.goto(`/projects/${key}/sprints`);
  await page.getByRole("button", { name: "New sprint" }).click();
  await page.getByRole("button", { name: "Create sprint" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByText("Active").first()).toBeVisible();

  // Vigie integration
  await page.goto(`/projects/${key}/settings`);
  await page.getByRole("button", { name: "Connect Vigie" }).click();
  const webhook = await page.locator("code").filter({ hasText: "/api/integrations/vigie/" }).innerText();
  const path = webhook.replace(/^https?:\/\/[^/]+/, "");

  const incident = {
    event: "monitor.down",
    title: "Checkout API is down",
    message: "https://api.example.com failed 2 consecutive check(s).\nReason: Unexpected status 502",
    severity: "critical",
    url: "https://vigie.example.com/monitors/m-1",
    data: { monitorId: "m-1", incidentId: `inc-${stamp}`, error: "Unexpected status 502" },
  };
  expect((await (await request.post(path, { data: { ...incident, event: "test", data: {} } })).json()).action).toBe("test");
  const created = await (await request.post(path, { data: incident })).json();
  expect(created).toMatchObject({ ok: true, action: "created", ticket: `${key}-3` });
  // A repeated alert for the same incident comments instead of duplicating
  expect((await (await request.post(path, { data: incident })).json()).action).toBe("commented");
  const closed = await (
    await request.post(path, {
      data: {
        ...incident,
        event: "monitor.recovered",
        title: "Checkout API is back up",
        message: "Responding again.",
        severity: "success",
      },
    })
  ).json();
  expect(closed).toMatchObject({ action: "closed", ticket: `${key}-3` });
  // Tamper with the token: always change its last character.
  const wrong = path.slice(0, -1) + (path.endsWith("x") ? "y" : "x");
  expect((await request.post(wrong, { data: incident })).status()).toBe(404);

  await page.goto(`/projects/${key}/tickets/3`);
  await expect(page.getByRole("heading", { name: "Checkout API is down" })).toBeVisible();
  await expect(page.getByText("Opened by Vigie")).toBeVisible();
  await expect(page.getByLabel("Status")).toHaveValue("done");
  await expect(page.getByLabel("Priority")).toHaveValue("urgent");
  await snap(page, "04-vigie-ticket");

  // List filters
  await page.goto(`/projects/${key}/list?type=incident&status=done`);
  await expect(page.getByRole("link", { name: /Checkout API is down/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /launch post/ })).toHaveCount(0);

  // REST API
  await page.goto("/settings/api-keys");
  await page.getByLabel("Key name").fill("CI");
  await page.getByRole("button", { name: "Create key" }).click();
  const secret = await page.locator("code").filter({ hasText: /^jl_/ }).innerText();
  const auth = { authorization: `Bearer ${secret}` };
  const posted = await request.post("/api/v1/tickets", {
    headers: auth,
    data: { project: key, title: "Created from CI", priority: "low" },
  });
  expect(posted.status()).toBe(201);
  const patched = await request.patch(`/api/v1/tickets/${key}-4`, { headers: auth, data: { status: "done" } });
  expect(patched.status()).toBe(200);
  const listed = await (await request.get(`/api/v1/tickets?project=${key}&status=done`, { headers: auth })).json();
  expect(listed.data.map((t: { ref: string }) => t.ref)).toEqual(expect.arrayContaining([`${key}-3`, `${key}-4`]));

  await page.goto(`/projects/${key}?sprint=all`);
  await snap(page, "02-board");
  await page.goto("/dashboard");
  await snap(page, "01-dashboard");
});

test("unauthenticated users are redirected to login", async ({ page }) => {
  await page.goto("/projects");
  await expect(page).toHaveURL(/\/login\?next=%2Fprojects/);
});
