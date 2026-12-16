import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import os from "node:os";

export const platform = process.platform; // "win32" | "darwin" | "linux" | …
export const isWindows = platform === "win32";
export const isMac = platform === "darwin";

export type Runtime = "docker" | "podman";

export type RunResult = { code: number; stdout: string; stderr: string };

/** Runs a command and captures its output. Never throws. */
export function run(
  cmd: string,
  args: string[],
  opts: {
    cwd?: string;
    input?: string;
    timeoutMs?: number;
    env?: Record<string, string>;
    onOutput?: (chunk: string) => void;
  } = {},
): Promise<RunResult> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let child;
    try {
      child = spawn(cmd, args, {
        cwd: opts.cwd,
        windowsHide: true,
        shell: false,
        env: opts.env ? { ...process.env, ...opts.env } : process.env,
      });
    } catch (err) {
      resolve({ code: 127, stdout: "", stderr: String(err) });
      return;
    }
    const timer = opts.timeoutMs ? setTimeout(() => child.kill(), opts.timeoutMs) : null;
    child.stdout?.on("data", (d) => {
      stdout += d;
      opts.onOutput?.(String(d));
    });
    child.stderr?.on("data", (d) => {
      stderr += d;
      opts.onOutput?.(String(d));
    });
    child.on("error", (err) => {
      if (timer) clearTimeout(timer);
      resolve({ code: 127, stdout, stderr: stderr + String(err) });
    });
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
    if (opts.input !== undefined) child.stdin?.end(opts.input);
  });
}

/** Runs a command attached to the user's terminal (logs -f, installers…). */
export function runInteractive(cmd: string, args: string[], cwd?: string): number {
  const result = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: false });
  return result.status ?? 1;
}

export async function commandExists(cmd: string): Promise<boolean> {
  const probe = isWindows ? await run("where", [cmd]) : await run("sh", ["-c", `command -v ${cmd}`]);
  return probe.code === 0;
}

export type RuntimeStatus = { runtime: Runtime; cli: boolean; compose: boolean; daemon: boolean };

export async function detectRuntime(runtime: Runtime): Promise<RuntimeStatus> {
  const cli = await commandExists(runtime);
  if (!cli) return { runtime, cli, compose: false, daemon: false };
  const [compose, info] = await Promise.all([
    run(runtime, ["compose", "version"], { timeoutMs: 15_000 }),
    run(runtime, ["info", "--format", "{{json .}}"], { timeoutMs: 20_000 }),
  ]);
  return { runtime, cli, compose: compose.code === 0, daemon: info.code === 0 };
}

/** Starts Docker Desktop on Windows / macOS when the CLI is present but the engine is not running. */
export async function startDockerDesktop(): Promise<boolean> {
  if (isWindows) {
    const exe = "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe";
    if (!existsSync(exe)) return false;
    spawn(exe, [], { detached: true, stdio: "ignore" }).unref();
    return true;
  }
  if (isMac) {
    return (await run("open", ["-a", "Docker"])).code === 0;
  }
  return (
    (await run("systemctl", ["--user", "start", "docker-desktop"])).code === 0 ||
    (await run("sudo", ["-n", "systemctl", "start", "docker"])).code === 0
  );
}

export async function waitFor(check: () => Promise<boolean>, timeoutMs: number, intervalMs = 2000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

export function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen(port, "0.0.0.0");
  });
}

export async function findFreePort(start: number): Promise<number> {
  for (let port = start; port < start + 100; port++) if (await isPortFree(port)) return port;
  return start;
}

export function openBrowser(url: string) {
  const [cmd, args] = isWindows ? ["cmd", ["/c", "start", "", url]] : isMac ? ["open", [url]] : ["xdg-open", [url]];
  try {
    spawn(cmd, args as string[], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  } catch {
    // No browser available (SSH session, server): the URL is printed anyway.
  }
}

export function defaultInstallDir() {
  return `${os.homedir()}${isWindows ? "\\" : "/"}jalon`;
}

export function lanAddress(): string | null {
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs ?? []) if (a.family === "IPv4" && !a.internal) return a.address;
  }
  return null;
}
