import { expect, test, type Page } from "@playwright/test";

// Single sign-on against a real Keycloak (realm e2e/keycloak/realm-acme.json). Runs when E2E_KEYCLOAK_URL is set.
const keycloak = process.env.E2E_KEYCLOAK_URL;
test.skip(!keycloak, "E2E_KEYCLOAK_URL not set");

const stamp = Date.now().toString(36);
const owner = { email: `owner-${stamp}@example.com`, password: "s3cure-passw0rd!" };

let directLink = "";

/** Through the e-mail form the first time, then through the workspace's direct link (other runs may share the domain). */
async function signInWithKeycloak(page: Page, email: string, username: string, password: string) {
  if (directLink) {
    await page.goto(directLink);
  } else {
    await page.goto("/login");
    await page.getByRole("link", { name: "Sign in with SSO" }).click();
    await page.getByLabel("Work email").fill(email);
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await page.waitForURL(/\/realms\/acme\//);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator("#kc-login").click();
}

async function signOut(page: Page) {
  await page.context().clearCookies();
}

async function passwordSignIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(owner.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe.configure({ mode: "serial" });

test("a workspace signs in through Keycloak, enforces SSO and keeps an emergency admin", async ({ page }) => {
  // The owner creates the workspace with a password.
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Olivia Owner");
  await page.getByLabel(/email/i).fill(owner.email);
  await page.getByLabel("Password").fill(owner.password);
  await page.getByLabel("Organization").fill(`Acme ${stamp}`);
  await page.getByRole("button", { name: /create (account|administrator)/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  // Connect Keycloak; people from acme.test become admins on first sign-in.
  await page.goto("/settings/sso");
  await expect(page.getByText("/api/auth/oidc/callback")).toBeVisible();
  await page.getByLabel("Issuer URL").fill(`${keycloak}/realms/acme`);
  await page.getByLabel("Client ID").fill("jalon");
  await page.getByLabel("Client secret").fill("jalon-e2e-client-secret");
  await page.getByLabel("Allowed e-mail domains").fill("acme.test");
  await page.getByLabel("Role of new people").selectOption("admin");
  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByText("Single sign-on configured")).toBeVisible();
  directLink = await page.locator("code").filter({ hasText: "/api/auth/oidc/start?c=" }).innerText();
  // The owner never signed in through SSO: enforcing is not possible yet.
  await expect(page.getByRole("switch", { name: "Require single sign-on" })).toBeDisabled();

  // Alice signs in with Keycloak: her account is created in the workspace.
  await signOut(page);
  const first = directLink;
  directLink = process.env.CI ? "" : first; // fresh database in CI: also cover the e-mail form
  await signInWithKeycloak(page, "alice@acme.test", "alice", "alice-password");
  directLink = first;
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText(`Acme ${stamp}`).first()).toBeVisible();

  // Alice (admin, proven SSO) makes it mandatory.
  await page.goto("/settings/sso");
  await page.getByRole("switch", { name: "Require single sign-on" }).click();
  await expect(page.getByText("Single sign-on is now mandatory")).toBeVisible();

  // Someone from another domain is refused, without an account being created.
  await signOut(page);
  await signInWithKeycloak(page, "alice@acme.test", "mallory", "mallory-password");
  await expect(page).toHaveURL(/sso_error=domain/);
  await expect(page.getByText(/not allowed in this workspace/)).toBeVisible();

  // The owner's password no longer works…
  await passwordSignIn(page);
  await expect(page.getByText(/requires single sign-on/)).toBeVisible();

  // …until Alice turns emergency access on and flags the owner (new browser session: Keycloak remembers Mallory).
  await signOut(page);
  await signInWithKeycloak(page, "alice@acme.test", "alice", "alice-password");
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/settings/sso");
  await page.getByRole("switch", { name: "Emergency password access", exact: true }).click();
  await expect(page.getByText("Emergency password access enabled")).toBeVisible();
  await page.getByRole("switch", { name: "Emergency password access for Olivia Owner" }).click();
  await expect(page.getByRole("switch", { name: "Emergency password access for Olivia Owner" })).toBeChecked();

  await signOut(page);
  await passwordSignIn(page);
  await expect(page).toHaveURL(/\/dashboard/);
});
