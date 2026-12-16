import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import composeTemplate from "../../compose.yaml";
import {
  defaultInstallDir,
  detectRuntime,
  findFreePort,
  isPortFree,
  isWindows,
  lanAddress,
  run,
  startDockerDesktop,
  waitFor,
  type Runtime,
  type RuntimeStatus,
} from "../../installer/src/system";

export const DEFAULT_IMAGE = "ghcr.io/maximebertrand-dev/jalon";
const STATE_FILE = ".jalon-setup.json";
const VOLUME = "jalon_pgdata";

export type Edition = "selfhosted" | "saas";
export type InstallState = {
  runtime: Runtime;
  port: number;
  url: string;
  image: string;
  tag: string;
  edition: Edition;
  installedAt: string;
};
export type InstallOptions = {
  dir: string;
  runtime: Runtime;
  port: number;
  url: string;
  edition: Edition;
  demo: boolean;
  image: string;
  tag: string;
  resetData: boolean;
};
export type Progress = (event: { step: string; status: "running" | "done" | "error"; detail?: string }) => void;
export type Result =
  { ok: true; url?: string } | { ok: false; error: string; code?: "auth" | "data-conflict" | "port" | "engine" };

// --- Environment -------------------------------------------------------------

export async function environment() {
  const [docker, podman] = await Promise.all([detectRuntime("docker"), detectRuntime("podman")]);
  const ready = [docker, podman].find((r) => r.cli && r.compose && r.daemon) ?? null;
  return {
    platform: process.platform,
    docker,
    podman,
    ready: ready?.runtime ?? null,
    suggestedPort: await findFreePort(3000),
    lan: lanAddress(),
    defaultDir: defaultInstallDir(),
  };
}

export async function startEngine(): Promise<Result> {
  if (!(await startDockerDesktop()))
    return { ok: false, code: "engine", error: "Docker Desktop could not be started automatically." };
  const up = await waitFor(async () => (await detectRuntime("docker")).daemon, 180_000, 3000);
  return up ? { ok: true } : { ok: false, code: "engine", error: "Docker did not start within 3 minutes." };
}

/** Launches the official installer of a container engine (visible to the user). */
export async function installEngine(kind: "docker" | "podman"): Promise<Result> {
  if (isWindows) {
    const id = kind === "docker" ? "Docker.DockerDesktop" : "RedHat.Podman-Desktop";
    const r = await run("winget", ["install", "-e", "--id", id, "--accept-package-agreements", "--accept-source-agreements"], {
      timeoutMs: 30 * 60_000,
    });
    return r.code === 0
      ? { ok: true }
      : { ok: false, code: "engine", error: r.stdout.split("\n").slice(-5).join("\n") || r.stderr };
  }
  if (process.platform === "darwin") {
    const r = await run("brew", ["install", "--cask", kind === "docker" ? "docker" : "podman-desktop"], {
      timeoutMs: 30 * 60_000,
    });
    return r.code === 0
      ? { ok: true }
      : { ok: false, code: "engine", error: "Homebrew is required, or download Docker Desktop from docker.com." };
  }
  return { ok: false, code: "engine", error: "Install Docker Engine with: curl -fsSL https://get.docker.com | sudo sh" };
}

export function portFree(port: number) {
  return isPortFree(port);
}

// --- Existing install --------------------------------------------------------

export function readState(dir: string): InstallState | null {
  try {
    return JSON.parse(readFileSync(path.join(dir, STATE_FILE), "utf8")) as InstallState;
  } catch {
    return null;
  }
}

function savedPassword(dir: string) {
  const env = path.join(dir, ".env");
  return existsSync(env) ? (/^POSTGRES_PASSWORD=(.+)$/m.exec(readFileSync(env, "utf8"))?.[1] ?? null) : null;
}

/**
 * The database volume keeps the password it was created with. A new install
 * without the previous .env would fail to authenticate, so detect it upfront.
 */
export async function dataConflict(runtime: Runtime, dir: string) {
  const exists = (await run(runtime, ["volume", "inspect", VOLUME])).code === 0;
  return exists && !savedPassword(dir);
}

// --- Install & lifecycle -----------------------------------------------------

function compose(runtime: Runtime, dir: string, args: string[]) {
  return run(runtime, ["compose", ...args], { cwd: dir, timeoutMs: 15 * 60_000 });
}

/** Only a valid TCP port is ever placed in the readiness URL (the value can come from the local state file). */
export function validPort(port: unknown): number | null {
  const n = Number(port);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : null;
}

export async function isReady(rawPort: number) {
  const port = validPort(rawPort);
  if (port === null) return false;
  try {
    return (await fetch(new URL(`http://127.0.0.1:${port}/api/ready`), { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

export async function registryLogin(runtime: Runtime, username: string, token: string): Promise<Result> {
  const r = await run(runtime, ["login", "ghcr.io", "-u", username, "--password-stdin"], { input: token });
  return r.code === 0 ? { ok: true } : { ok: false, code: "auth", error: r.stderr.trim() || "Login failed" };
}

async function pull(runtime: Runtime, ref: string): Promise<Result> {
  const r = await run(runtime, ["pull", ref], { timeoutMs: 20 * 60_000 });
  if (r.code === 0) return { ok: true };
  if ((await run(runtime, ["image", "inspect", ref])).code === 0) return { ok: true }; // offline, local copy
  const denied = /denied|unauthorized|authentication required/i.test(r.stderr + r.stdout);
  return { ok: false, code: denied ? "auth" : undefined, error: r.stderr.trim().split("\n").slice(-3).join("\n") };
}

async function startAndWait(state: InstallState, dir: string, progress: Progress): Promise<Result> {
  progress({ step: "start", status: "running" });
  const up = await compose(state.runtime, dir, ["up", "-d", "--remove-orphans"]);
  if (up.code !== 0) {
    const logs = await compose(state.runtime, dir, ["logs", "--tail", "20", "migrate", "web"]);
    const detail = /auth_failed|password authentication failed/.test(logs.stdout + logs.stderr)
      ? "The existing database uses another password. Reinstall and choose “Start fresh”."
      : up.stderr.trim().split("\n").slice(-6).join("\n") || logs.stdout.slice(-800);
    progress({ step: "start", status: "error", detail });
    return { ok: false, error: detail };
  }
  progress({ step: "start", status: "done" });
  progress({ step: "ready", status: "running" });
  if (!(await waitFor(() => isReady(state.port), 180_000, 2000))) {
    const logs = await compose(state.runtime, dir, ["logs", "--tail", "30"]);
    const detail = (logs.stdout || logs.stderr).slice(-1500);
    progress({ step: "ready", status: "error", detail });
    return { ok: false, error: "Jalon did not become ready in 3 minutes." };
  }
  progress({ step: "ready", status: "done" });
  return { ok: true, url: state.url };
}

export async function install(o: InstallOptions, progress: Progress): Promise<Result> {
  if (!(await isPortFree(o.port)) && !(await isReady(o.port)))
    return { ok: false, code: "port", error: `Port ${o.port} is already used by another program.` };

  if (await dataConflict(o.runtime, o.dir)) {
    if (!o.resetData)
      return { ok: false, code: "data-conflict", error: "A database from a previous Jalon install exists on this machine." };
    progress({ step: "files", status: "running", detail: "Removing previous data" });
    await run(o.runtime, ["rm", "-f", "jalon-web-1", "jalon-migrate-1", "jalon-postgres-1"]);
    await run(o.runtime, ["volume", "rm", "-f", VOLUME]);
  }

  progress({ step: "image", status: "running", detail: `${o.image}:${o.tag}` });
  const pulled = await pull(o.runtime, `${o.image}:${o.tag}`);
  if (!pulled.ok) {
    progress({ step: "image", status: "error", detail: pulled.error });
    return pulled;
  }
  progress({ step: "image", status: "done" });

  progress({ step: "files", status: "running" });
  mkdirSync(o.dir, { recursive: true });
  writeFileSync(path.join(o.dir, "compose.yaml"), composeTemplate.replace(/^\s*build: \.\s*$/m, ""));
  const password = savedPassword(o.dir) ?? randomBytes(24).toString("base64url");
  writeFileSync(
    path.join(o.dir, ".env"),
    [
      "# Generated by Jalon Setup.",
      `POSTGRES_PASSWORD=${password}`,
      `JALON_PUBLIC_URL=${o.url}`,
      `JALON_EDITION=${o.edition}`,
      `JALON_PORT=${o.port}`,
      `JALON_IMAGE=${o.image}`,
      `JALON_TAG=${o.tag}`,
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
  const state: InstallState = {
    runtime: o.runtime,
    port: o.port,
    url: o.url,
    image: o.image,
    tag: o.tag,
    edition: o.edition,
    installedAt: new Date().toISOString(),
  };
  writeFileSync(path.join(o.dir, STATE_FILE), JSON.stringify(state, null, 2));
  progress({ step: "files", status: "done" });

  const started = await startAndWait(state, o.dir, progress);
  if (!started.ok) return started;

  if (o.demo) {
    progress({ step: "demo", status: "running" });
    const seed = await compose(o.runtime, o.dir, ["run", "--rm", "web", "seed"]);
    progress({
      step: "demo",
      status: seed.code === 0 ? "done" : "error",
      detail: seed.code === 0 ? undefined : "Demo data could not be loaded",
    });
  }
  return { ok: true, url: o.demo ? `${o.url}/login` : `${o.url}/setup` };
}

export async function status(dir: string) {
  const state = readState(dir);
  if (!state) return null;
  const ps = await compose(state.runtime, dir, ["ps", "--format", "{{.Service}}\t{{.State}}"]);
  const services = Object.fromEntries(
    ps.stdout
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((l) => l.split("\t") as [string, string]),
  );
  return { ...state, dir, ready: await isReady(state.port), services };
}

export async function lifecycle(
  dir: string,
  action: "start" | "stop" | "restart" | "update" | "uninstall",
  options: { keepData?: boolean } = {},
  progress: Progress = () => {},
): Promise<Result> {
  const state = readState(dir);
  if (!state) return { ok: false, error: "Jalon is not installed here." };
  switch (action) {
    case "start":
      return startAndWait(state, dir, progress);
    case "stop": {
      const r = await compose(state.runtime, dir, ["stop"]);
      return r.code === 0 ? { ok: true } : { ok: false, error: r.stderr };
    }
    case "restart":
      await compose(state.runtime, dir, ["down"]);
      return startAndWait(state, dir, progress);
    case "update": {
      progress({ step: "image", status: "running" });
      const pulled = await pull(state.runtime, `${state.image}:${state.tag}`);
      progress({ step: "image", status: pulled.ok ? "done" : "error", detail: pulled.ok ? undefined : pulled.error });
      if (!pulled.ok) return pulled;
      return startAndWait(state, dir, progress);
    }
    case "uninstall": {
      await compose(state.runtime, dir, ["down", ...(options.keepData ? [] : ["-v"])]);
      for (const f of [STATE_FILE, "compose.yaml", ...(options.keepData ? [] : [".env"])])
        rmSync(path.join(dir, f), { force: true });
      return { ok: true };
    }
  }
}

export async function logs(dir: string) {
  const state = readState(dir);
  if (!state) return "";
  const r = await compose(state.runtime, dir, ["logs", "--tail", "200", "--no-color"]);
  return r.stdout || r.stderr;
}

export type { RuntimeStatus };
