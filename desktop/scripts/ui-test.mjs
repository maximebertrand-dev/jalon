// End-to-end test of the packaged desktop app: node desktop/scripts/ui-test.mjs <shots-dir>
// Installs Jalon through the UI, checks it is reachable, then uninstalls it (data removed).
import path from "node:path";
import { _electron as electron } from "@playwright/test";

const shots = process.argv[2];
const exe = path.resolve(import.meta.dirname, "..", "release", "win-unpacked", "Jalon.exe");
const app = await electron.launch({ executablePath: exe, args: [] });
const page = await app.firstWindow();
const snap = (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const step = async (name, fn) => {
  process.stdout.write(`• ${name}… `);
  await fn();
  console.log("ok");
};

try {
  await step("welcome", async () => {
    await page.getByRole("heading", { name: "Install Jalon" }).waitFor();
    await snap("1-welcome");
  });
  await step("engine check → settings", async () => {
    await page.getByRole("button", { name: "Get started →" }).click();
    await page.getByRole("heading", { name: "Settings" }).waitFor({ timeout: 60_000 });
    await snap("2-settings");
  });
  await step("install", async () => {
    await page.getByRole("button", { name: "Install", exact: true }).click();
    await page.getByRole("heading", { name: "Installing Jalon" }).waitFor();
    await page.waitForTimeout(4000);
    await snap("3-installing");
    await page.getByRole("heading", { name: "Jalon is ready" }).waitFor({ timeout: 300_000 });
    await snap("4-done");
  });
  await step("manage", async () => {
    await page.getByRole("button", { name: "Manage installation" }).click();
    await page.getByText("Running").waitFor({ timeout: 30_000 });
    await snap("5-manage");
  });
  await step("uninstall", async () => {
    await page.getByRole("button", { name: "Uninstall" }).click();
    await page.getByRole("checkbox").uncheck();
    await page.getByRole("button", { name: "Uninstall" }).click();
    await page.getByRole("heading", { name: "Install Jalon" }).waitFor({ timeout: 120_000 });
  });
  console.log("UI test passed");
} catch (err) {
  await snap("error");
  console.error("\nUI test failed:", err.message);
  process.exitCode = 1;
} finally {
  await app.close();
}
