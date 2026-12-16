// End-to-end test of the packaged desktop app: node desktop/scripts/ui-test.mjs <shots-dir> [engine]
// Installs Jalon through the UI with the chosen engine (default: the recommended one), checks it is
// reachable, then uninstalls everything (including the Jalon WSL engine when it was used).
import path from "node:path";
import { _electron as electron } from "@playwright/test";

const shots = process.argv[2];
const engine = process.argv[3]; // "Jalon engine" | "My Docker" | "My Podman"
const exe = path.resolve(import.meta.dirname, "..", "release", "win-unpacked", "Jalon.exe");
const app = await electron.launch({ executablePath: exe, args: [] });
const page = await app.firstWindow();
const snap = (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const step = async (name, fn) => {
  const started = Date.now();
  process.stdout.write(`• ${name}… `);
  await fn();
  console.log(`ok (${Math.round((Date.now() - started) / 1000)}s)`);
};

try {
  await step("welcome", async () => {
    await page.getByRole("heading", { name: "Install Jalon" }).waitFor();
    await snap("1-welcome");
  });
  await step("engine choice", async () => {
    await page.getByRole("button", { name: "Get started →" }).click();
    await page.getByRole("heading", { name: "Where should Jalon run?" }).waitFor({ timeout: 60_000 });
    if (engine) await page.getByRole("radio").filter({ hasText: engine }).click();
    await snap("2-engine");
    await page.getByRole("button", { name: "Continue →" }).click();
  });
  await step("settings", async () => {
    await page.getByRole("heading", { name: "Settings" }).waitFor();
    await page.getByText("Software sources").click();
    await snap("3-settings");
    await page.getByRole("button", { name: "Review changes →" }).click();
  });
  await step("plan", async () => {
    await page.getByRole("heading", { name: "Here is what will happen" }).waitFor({ timeout: 60_000 });
    await snap("4-plan");
    await page.getByLabel("I have read the list of changes").check();
    await page.getByRole("button", { name: "Install", exact: true }).click();
  });
  await step("install (engine + Jalon)", async () => {
    await page.getByRole("heading", { name: "Installing Jalon" }).waitFor();
    await page.waitForTimeout(15_000);
    await snap("5-installing");
    await page.getByRole("heading", { name: /Jalon is ready|Something went wrong/ }).waitFor({ timeout: 20 * 60_000 });
    await snap("6-result");
    if (await page.getByRole("heading", { name: "Something went wrong" }).isVisible())
      throw new Error("installation failed (see 6-result.png)");
  });
  await step("manage", async () => {
    await page.getByRole("button", { name: "Manage installation" }).click();
    await page.getByText("Running").waitFor({ timeout: 60_000 });
    await snap("7-manage");
  });
  await step("backup", async () => {
    await page.getByRole("button", { name: "Back up data" }).click();
    await page.getByText(/Backup saved/).waitFor({ timeout: 120_000 });
    await snap("8-backup");
  });
  await step("uninstall everything", async () => {
    await page.getByRole("button", { name: "Uninstall" }).click();
    const boxes = page.getByRole("checkbox");
    if ((await boxes.count()) > 1) await boxes.nth(1).check();
    else await boxes.first().uncheck();
    await snap("9-uninstall");
    await page.getByRole("button", { name: "Uninstall", exact: true }).click();
    await page.getByRole("heading", { name: "Install Jalon" }).waitFor({ timeout: 10 * 60_000 });
  });
  console.log("UI test passed");
} catch (err) {
  await snap("error");
  console.error("\nUI test failed:", err.message);
  process.exitCode = 1;
} finally {
  await app.close();
}
