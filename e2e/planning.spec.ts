import { expect, test } from "@playwright/test";

const stamp = Date.now().toString(36);
const key = `P${stamp
  .slice(-4)
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, "X")}`;
const iso = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test("a lead plans a project with a Gantt chart, agile reports and a SWOT", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Margaret Hamilton");
  await page.getByLabel(/email/i).fill(`margaret-${stamp}@example.com`);
  await page.getByLabel("Password").fill("s3cure-passw0rd!");
  await page.getByLabel("Organization").fill(`Apollo ${stamp}`);
  await page.getByRole("button", { name: /create (account|administrator)/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  await page.goto("/projects/new");
  await page.getByLabel("Project name").fill("Guidance computer");
  await page.getByLabel("Key").fill(key);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${key}$`));

  // The planning views are one click away from every project.
  for (const tab of ["Gantt", "Agile", "SWOT"]) await expect(page.getByRole("link", { name: tab })).toBeVisible();

  // A dated ticket appears on the Gantt chart
  await page.goto(`/projects/${key}/new`);
  await page.getByLabel("Title").fill("Write the landing software");
  await page.getByLabel("Estimate").fill("3");
  await page.getByLabel("Start date").fill(iso(0));
  await page.getByLabel("Due date").fill(iso(2));
  await page.getByRole("button", { name: "Create ticket" }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${key}/tickets/1$`));

  // A milestone, then link the ticket to it
  await page.getByRole("link", { name: "Gantt" }).click();
  await page.getByRole("button", { name: "New milestone" }).click();
  await page.getByLabel("Milestone", { exact: true }).fill("Moon landing");
  await page.getByLabel("Date", { exact: true }).fill(iso(10));
  await page.getByRole("button", { name: "Add milestone" }).click();
  await expect(page.getByText("Moon landing").first()).toBeVisible();

  await page.goto(`/projects/${key}/tickets/1`);
  await page.getByLabel("Milestone", { exact: true }).selectOption({ label: "Moon landing" });
  await expect(page.getByText(/linked to milestone Moon landing/)).toBeVisible();

  // Keyboard scheduling: → moves the bar by one day
  await page.goto(`/projects/${key}/gantt`);
  const bar = page.getByRole("slider", { name: `${key}-1 Write the landing software` });
  await expect(bar).toBeVisible();
  await bar.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(`${key}-1 ·`)).toBeVisible();
  await page.goto(`/projects/${key}/tickets/1`);
  await expect(page.getByLabel("Start date")).toHaveValue(iso(1));
  await expect(page.getByLabel("Due date")).toHaveValue(iso(3));

  // Mouse: dragging the bar's right edge makes it longer
  await page.goto(`/projects/${key}/gantt`);
  await page.getByRole("button", { name: "Weeks" }).click();
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width - 3, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 70, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText(`${key}-1 ·`)).toBeVisible();
  await page.goto(`/projects/${key}/tickets/1`);
  await expect(page.getByLabel("Due date")).not.toHaveValue(iso(3));

  // Agile reports: burndown once a sprint runs
  await page.goto(`/projects/${key}/agile`);
  await expect(page.getByText("No active sprint")).toBeVisible();
  await page.goto(`/projects/${key}/sprints`);
  await page.getByRole("button", { name: "New sprint" }).click();
  await page.getByRole("button", { name: "Create sprint" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByText("Active").first()).toBeVisible();
  await page.goto(`/projects/${key}/tickets/1`);
  await page.getByLabel("Sprint", { exact: true }).selectOption({ index: 1 });
  await expect(page.getByText(/moved to Sprint 1/)).toBeVisible();
  await page.goto(`/projects/${key}/agile`);
  await expect(page.getByRole("img", { name: /Burndown: 3 pts remaining of 3/ })).toBeVisible();

  // SWOT: add a weakness and turn it into a ticket
  await page.goto(`/projects/${key}/swot`);
  await page.getByLabel("Add to Weaknesses").fill("No simulator for abort scenarios");
  await page.keyboard.press("Enter");
  const item = page.getByRole("listitem").filter({ hasText: "No simulator for abort scenarios" });
  await expect(item).toBeVisible();
  await item.hover();
  await item.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Create a ticket" }).click();
  await expect(item.getByRole("link", { name: `${key}-2` })).toBeVisible();
  await page.goto(`/projects/${key}/tickets/2`);
  await expect(page.getByRole("heading", { name: "No simulator for abort scenarios" })).toBeVisible();
  await expect(page.getByLabel("Status")).toHaveValue("backlog");
});
