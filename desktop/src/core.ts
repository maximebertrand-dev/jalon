import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import composeTemplate from "../../compose.yaml";
import { defaultInstallDir, findFreePort, isPortFree, lanAddress, startDockerDesktop, waitFor } from "../../installer/src/system";
import {
  ALPINE,
  createDistro,
  downloadRootfs,
  engineExec,
  enableWsl,
  existingEngines,
  exposeOnLan,
  installEngine,
  jalonEnginePlan,
  removeJalonEngine,
  startJalonEngine,
  toDistroPath,
  wslState,
  type EngineKind,
  type PlannedAction,
} from "./engine";
import { journalFile, log } from "./journal";

export const DEFAULT_IMAGE = "ghcr.io/maximebertrand-dev/jalon";
const STATE_FILE = ".jalon-setup.json";
const VOLUME = "jalon_pgdata";

export type Edition = "selfhosted" | "saas";
export type InstallState = {
  engine: EngineKind;
  port: number;
  url: string;
  image: string;
  tag: string;
  edition: Edition;
  lan: boolean;
  installedAt: string;
};
export type InstallOptions = {
  dir: string;
  engine: EngineKind;
  port: number;
  url: string;
  lan: boolean;
  edition: Edition;
  demo: boolean;
  image: string;
  tag: string;
  /** Offline install: a `docker save` archive of the Jalon image instead of a registry download. */
  imageFile?: string | null;
  mirror: string;
  resetData: boolean;
};
export type Progress = (event: { step: string; status: "running" | "done" | "error"; detail?: string }) => void;
export type Result =
  | { ok: true; url?: string; restartRequired?: boolean }
  | { ok: false; error: string; code?: "auth" | "data-conflict" | "port" | "engine" };

// --- Environment & plan ------------------------------------------------------

export async function environment() {
  const [wsl, engines] = await Promise.all([wslState(), existingEngines()]);
  const usable = (r: { cli: boolean; compose: boolean; daemon: boolean }) => r.cli && r.compose && r.daemon;
  const available: EngineKind[] = [];
  if (process.platform === "win32") available.push("jalon-wsl");
  if (engines.docker.cli) available.push("docker");
  if (engines.podman.cli) available.push("podman");
  return {
    platform: process.platform,
    wsl,
    docker: engines.docker,
    podman: engines.podman,
    usable: { docker: usable(engines.docker), podman: usable(engines.podman), "jalon-wsl": wsl.running },
    available,
    // On Windows, Jalon's own engine is the default: open source, isolated, fully removable.
    recommended: (process.platform === "win32"
      ? "jalon-wsl"
      : usable(engines.docker)
        ? "docker"
        : usable(engines.podman)
          ? "podman"
          : null) as EngineKind | null,
    suggestedPort: await findFreePort(3000),
    lan: lanAddress(),
    defaultDir: defaultInstallDir(),
    mirror: ALPINE.defaultMirror,
    journal: journalFile(),
  };
}

/** Everything that will change on this computer, shown to the user before anything runs. */
export async function plan(o: InstallOptions): Promise<PlannedAction[]> {
  const actions: PlannedAction[] = [];
  if (o.engine === "jalon-wsl")
    actions.push(...jalonEnginePlan(await wslState(), { mirror: o.mirror, exposeLan: o.lan, port: o.port }));
  else
    actions.push({
      id: "engine",
      title: `Use your existing ${o.engine === "docker" ? "Docker" : "Podman"}`,
      detail: "No change to your container engine.",
    });
  if (o.resetData) {
    actions.push({
      id: "reset",
      title: "Delete the database of a previous installation",
      detail: `Removes the “${VOLUME}” volume. Old projects and tickets are lost.`,
    });
  }
  actions.push(
    o.imageFile
      ? { id: "image", title: "Import Jalon from a file (offline)", detail: o.imageFile }
      : { id: "image", title: `Download Jalon (≈ 120 MB)`, detail: `${o.image}:${o.tag}` },
    {
      id: "files",
      title: `Create the folder ${o.dir}`,
      detail:
        "compose.yaml (service definition) and .env (settings, with a randomly generated database password, readable only by you).",
    },
    {
      id: "start",
      title: "Start Jalon",
      detail: `Downloads the PostgreSQL 17 database image (docker.io/library/postgres:17-alpine, Docker Hub) if not present, then starts the database and the web application at ${o.url}.`,
    },
  );
  if (o.demo) actions.push({ id: "demo", title: "Add demo data", detail: "Two sample projects with tickets." });
  return actions;
}

// --- Existing install ---------------------------------------------------------

export function readState(dir: string): InstallState | null {
  try {
    const raw = JSON.parse(readFileSync(path.join(dir, STATE_FILE), "utf8"));
    // Files written by earlier versions stored the engine as `runtime`.
    const kind = raw.engine ?? raw.runtime;
    // The engine kind selects the executable we launch: only accept known values.
    const engine: EngineKind | null =
      kind === "jalon-wsl" ? "jalon-wsl" : kind === "docker" ? "docker" : kind === "podman" ? "podman" : null;
    const port = validPort(raw.port);
    if (!engine || port === null) return null;
    return { lan: false, ...raw, engine, port } as InstallState;
  } catch {
    return null;
  }
}

function savedPassword(dir: string) {
  const env = path.join(dir, ".env");
  return existsSync(env) ? (/^POSTGRES_PASSWORD=(.+)$/m.exec(readFileSync(env, "utf8"))?.[1] ?? null) : null;
}

const compose = (engine: EngineKind, dir: string, args: string[], quiet = false) =>
  engineExec(engine, ["compose", ...args], { cwd: dir, timeoutMs: 15 * 60_000, quiet });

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

export async function ensureEngine(engine: EngineKind): Promise<Result> {
  if (engine === "jalon-wsl") {
    try {
      await startJalonEngine();
      return { ok: true };
    } catch (err) {
      return { ok: false, code: "engine", error: (err as Error).message };
    }
  }
  if ((await engineExec(engine, ["info"], { quiet: true, timeoutMs: 20_000 })).code === 0) return { ok: true };
  if (engine === "docker" && (await startDockerDesktop())) {
    if (await waitFor(async () => (await engineExec("docker", ["info"], { quiet: true })).code === 0, 180_000, 3000))
      return { ok: true };
  }
  return { ok: false, code: "engine", error: `${engine} is not running.` };
}

export async function registryLogin(engine: EngineKind, username: string, token: string): Promise<Result> {
  const r = await engineExec(engine, ["login", "ghcr.io", "-u", username, "--password-stdin"], { input: token });
  return r.code === 0 ? { ok: true } : { ok: false, code: "auth", error: r.stderr.trim() || "Login failed" };
}

// --- Install --------------------------------------------------------------------

async function step<T>(progress: Progress, id: string, fn: () => Promise<T>): Promise<T> {
  progress({ step: id, status: "running" });
  try {
    const value = await fn();
    progress({ step: id, status: "done" });
    return value;
  } catch (err) {
    progress({ step: id, status: "error", detail: (err as Error).message });
    throw err;
  }
}

export async function install(o: InstallOptions, progress: Progress): Promise<Result> {
  log(
    "info",
    `Installation started: engine=${o.engine}, folder=${o.dir}, port=${o.port}, image=${o.imageFile ?? `${o.image}:${o.tag}`}`,
  );
  try {
    if (!(await isPortFree(o.port)) && !(await isReady(o.port))) {
      return { ok: false, code: "port", error: `Port ${o.port} is already used by another program.` };
    }

    // 1. Container engine
    if (o.engine === "jalon-wsl") {
      let state = await wslState();
      if (!state.available) {
        const enabled = await step(progress, "wsl", enableWsl);
        if (!enabled)
          return {
            ok: false,
            code: "engine",
            error: "WSL could not be turned on (approval refused or unsupported Windows edition).",
          };
        state = await wslState();
        if (!state.available) {
          log("info", "Windows needs to restart to finish turning on WSL.");
          return { ok: true, restartRequired: true };
        }
      }
      if (!state.distro) {
        const rootfs = await step(progress, "rootfs", () => downloadRootfs(o.mirror));
        await step(progress, "distro", () => createDistro(rootfs));
      }
      if (!state.engine) await step(progress, "engine", () => installEngine(o.mirror));
      await step(progress, "start-engine", startJalonEngine);
    } else {
      const ready = await step(progress, "engine", async () => {
        const r = await ensureEngine(o.engine);
        if (!r.ok) throw new Error(r.error);
        return r;
      });
      if (!ready.ok) return ready;
    }

    // 2. Previous data
    const volumeExists = (await engineExec(o.engine, ["volume", "inspect", VOLUME], { quiet: true })).code === 0;
    if (volumeExists && !savedPassword(o.dir)) {
      if (!o.resetData)
        return { ok: false, code: "data-conflict", error: "A database from a previous Jalon install exists on this machine." };
      await step(progress, "reset", async () => {
        await engineExec(o.engine, ["rm", "-f", "jalon-web-1", "jalon-migrate-1", "jalon-postgres-1"]);
        await engineExec(o.engine, ["volume", "rm", "-f", VOLUME]);
      });
    }

    // 3. Image (registry or offline file)
    const imageResult = await step(progress, "image", async () => {
      if (o.imageFile) {
        const source = o.engine === "jalon-wsl" ? await toDistroPath(o.imageFile) : o.imageFile;
        const r = await engineExec(o.engine, ["load", "-i", source], { timeoutMs: 20 * 60_000 });
        if (r.code !== 0) throw new Error(`Import failed: ${r.stderr.trim()}`);
        return { ok: true as const };
      }
      const ref = `${o.image}:${o.tag}`;
      const r = await engineExec(o.engine, ["pull", ref], { timeoutMs: 20 * 60_000 });
      if (r.code === 0 || (await engineExec(o.engine, ["image", "inspect", ref], { quiet: true })).code === 0)
        return { ok: true as const };
      const denied = /denied|unauthorized|authentication required/i.test(r.stderr + r.stdout);
      throw Object.assign(new Error(r.stderr.trim().split("\n").slice(-3).join("\n") || "Download failed"), { denied });
    }).catch((err: Error & { denied?: boolean }) => ({
      ok: false as const,
      code: err.denied ? ("auth" as const) : undefined,
      error: err.message,
    }));
    if (!imageResult.ok) return imageResult;

    // 4. Files
    await step(progress, "files", async () => {
      mkdirSync(o.dir, { recursive: true });
      writeFileSync(path.join(o.dir, "compose.yaml"), composeTemplate.replace(/^\s*build: \.\s*$/m, ""));
      const password = savedPassword(o.dir) ?? randomBytes(24).toString("base64url");
      writeFileSync(
        path.join(o.dir, ".env"),
        [
          "# Generated by Jalon Setup. See the journal for every change made to this computer.",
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
        engine: o.engine,
        port: o.port,
        url: o.url,
        image: o.image,
        tag: o.tag,
        edition: o.edition,
        lan: o.lan,
        installedAt: new Date().toISOString(),
      };
      writeFileSync(path.join(o.dir, STATE_FILE), JSON.stringify(state, null, 2));
      log("info", `Wrote ${path.join(o.dir, "compose.yaml")}, .env (password masked) and ${STATE_FILE}`);
    });

    // 5. Start
    const started = await startServices(o.engine, o.dir, o.port, progress);
    if (!started.ok) return started;

    if (o.lan && o.engine === "jalon-wsl") {
      await step(progress, "lan", async () => {
        if (!(await exposeOnLan(o.port))) throw new Error("Port forwarding was not added (approval refused).");
      }).catch(() => undefined);
    }
    if (o.demo) {
      await step(progress, "demo", async () => {
        if ((await compose(o.engine, o.dir, ["run", "--rm", "web", "seed"])).code !== 0)
          throw new Error("Demo data could not be loaded");
      }).catch(() => undefined);
    }
    log("info", "Installation finished ✔");
    return { ok: true, url: o.demo ? `${o.url}/login` : `${o.url}/setup` };
  } catch (err) {
    log("error", (err as Error).message);
    return { ok: false, error: (err as Error).message };
  }
}

async function startServices(engine: EngineKind, dir: string, port: number, progress: Progress): Promise<Result> {
  progress({ step: "start", status: "running" });
  const up = await compose(engine, dir, ["up", "-d", "--remove-orphans"]);
  if (up.code !== 0) {
    const logs = await compose(engine, dir, ["logs", "--tail", "20", "migrate", "web"], true);
    const detail = /auth_failed|password authentication failed/.test(logs.stdout + logs.stderr)
      ? "The existing database uses another password. Reinstall and choose “Start fresh”."
      : up.stderr.trim().split("\n").slice(-6).join("\n") || logs.stdout.slice(-800);
    progress({ step: "start", status: "error", detail });
    return { ok: false, error: detail };
  }
  progress({ step: "start", status: "done" });
  progress({ step: "ready", status: "running" });
  if (!(await waitFor(() => isReady(port), 180_000, 2000))) {
    const logs = await compose(engine, dir, ["logs", "--tail", "30"], true);
    progress({ step: "ready", status: "error", detail: (logs.stdout || logs.stderr).slice(-1500) });
    return { ok: false, error: "Jalon did not become ready in 3 minutes." };
  }
  progress({ step: "ready", status: "done" });
  return { ok: true };
}

// --- Lifecycle --------------------------------------------------------------------

export async function status(dir: string) {
  const state = readState(dir);
  if (!state) return null;
  const ps = await compose(state.engine, dir, ["ps", "--format", "{{.Service}}\t{{.State}}"], true);
  const services = Object.fromEntries(
    ps.stdout
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((l) => l.split("\t") as [string, string]),
  );
  return { ...state, dir, ready: await isReady(state.port), services, journal: journalFile() };
}

export async function backup(dir: string): Promise<Result & { file?: string }> {
  const state = readState(dir);
  if (!state) return { ok: false, error: "Jalon is not installed here." };
  log("action", "Backing up the database");
  const r = await engineExec(
    state.engine,
    ["compose", "exec", "-T", "postgres", "pg_dump", "-U", "jalon", "--clean", "--if-exists", "jalon"],
    {
      cwd: dir,
      timeoutMs: 30 * 60_000,
      quiet: true,
    },
  );
  if (r.code !== 0) return { ok: false, error: r.stderr.trim() || "Backup failed (is Jalon running?)" };
  const folder = path.join(dir, "backups");
  mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `jalon-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`);
  writeFileSync(file, r.stdout, { mode: 0o600 });
  log("info", `Backup written to ${file} (${Math.round(r.stdout.length / 1024)} KB)`);
  return { ok: true, file };
}

export async function lifecycle(
  dir: string,
  action: "start" | "stop" | "restart" | "update" | "uninstall",
  options: { keepData?: boolean; removeEngine?: boolean } = {},
  progress: Progress = () => {},
): Promise<Result> {
  const state = readState(dir);
  if (!state) return { ok: false, error: "Jalon is not installed here." };
  log("info", `Requested: ${action}`);
  if (action !== "uninstall" || state.engine === "jalon-wsl") {
    const engine = await ensureEngine(state.engine);
    if (!engine.ok) return engine;
  }
  switch (action) {
    case "start":
      return startServices(state.engine, dir, state.port, progress);
    case "stop": {
      const r = await compose(state.engine, dir, ["stop"]);
      return r.code === 0 ? { ok: true } : { ok: false, error: r.stderr };
    }
    case "restart":
      await compose(state.engine, dir, ["down"]);
      return startServices(state.engine, dir, state.port, progress);
    case "update": {
      const r = await engineExec(state.engine, ["pull", `${state.image}:${state.tag}`], { timeoutMs: 20 * 60_000 });
      if (r.code !== 0) return { ok: false, error: r.stderr.trim() };
      return startServices(state.engine, dir, state.port, progress);
    }
    case "uninstall": {
      const keep = options.keepData ?? true;
      await compose(state.engine, dir, ["down", ...(keep ? [] : ["-v"])]);
      for (const f of [STATE_FILE, "compose.yaml", ...(keep ? [] : [".env"])]) rmSync(path.join(dir, f), { force: true });
      if (state.engine === "jalon-wsl" && options.removeEngine) await removeJalonEngine(state.lan ? state.port : undefined);
      log("info", keep ? "Jalon removed, database kept" : "Jalon and its data removed");
      return { ok: true };
    }
  }
}

export async function logs(dir: string) {
  const state = readState(dir);
  if (!state) return "";
  const r = await compose(state.engine, dir, ["logs", "--tail", "200", "--no-color"], true);
  return r.stdout || r.stderr;
}

export function readJournal() {
  try {
    return readFileSync(journalFile(), "utf8").split("\n").slice(-400).join("\n");
  } catch {
    return "";
  }
}

export type { EngineKind, PlannedAction };

export function portFree(port: number) {
  return isPortFree(port);
}
