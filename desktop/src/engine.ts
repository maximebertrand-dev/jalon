import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { detectRuntime, run, type RunResult } from "../../installer/src/system";
import { dataDir, log, redact } from "./journal";

/**
 * Container engines Jalon can use.
 * - "jalon-wsl": Windows only. A dedicated WSL 2 distribution (Alpine Linux + open-source
 *   Docker Engine) created and owned by Jalon. No Docker Desktop, no account, removable in one click.
 * - "docker" / "podman": an engine the user already has.
 */
export type EngineKind = "jalon-wsl" | "docker" | "podman";

export const DISTRO = "jalon";

/** Pinned base image for the Jalon engine. The checksum is verified before use. */
export const ALPINE = {
  version: "3.25.1",
  file: "alpine-minirootfs-3.25.1-x86_64.tar.gz",
  sha256: "b1382140c8e6c1b83d2aa7a1e2f1ea96d049110e9e75f79ea64af63ec0fa5a53",
  defaultMirror: "https://dl-cdn.alpinelinux.org/alpine",
};

export type ExecOptions = { cwd?: string; input?: string; timeoutMs?: number; quiet?: boolean };

/** Runs a command, logging it (secrets masked) and streaming its output to the journal. */
export async function exec(cmd: string, args: string[], opts: ExecOptions = {}): Promise<RunResult> {
  if (!opts.quiet) log("command", `${cmd} ${redact(args).join(" ")}`);
  const result = await run(cmd, args, {
    cwd: opts.cwd,
    input: opts.input,
    timeoutMs: opts.timeoutMs,
    env: { WSL_UTF8: "1" },
    onOutput: opts.quiet ? undefined : (chunk) => chunk.split(/\r?\n/).forEach((l) => log("output", l)),
  });
  if (!opts.quiet && result.code !== 0) log("error", `exit code ${result.code}`);
  return result;
}

const wsl = (args: string[], opts?: ExecOptions) => exec("wsl.exe", args, opts);
const inDistro = (script: string, opts?: ExecOptions) => wsl(["-d", DISTRO, "-u", "root", "--", "sh", "-c", script], opts);

/** Runs `docker …` with the selected engine (inside the Jalon distribution when needed). */
export function engineExec(kind: EngineKind, args: string[], opts: ExecOptions = {}) {
  if (kind === "jalon-wsl") {
    return wsl(["-d", DISTRO, "-u", "root", ...(opts.cwd ? ["--cd", opts.cwd] : []), "--", "docker", ...args], {
      ...opts,
      cwd: undefined,
    });
  }
  return exec(kind, args, opts);
}

// --- Discovery ----------------------------------------------------------------

export type WslState = { available: boolean; distro: boolean; engine: boolean; running: boolean };

export async function wslState(): Promise<WslState> {
  if (process.platform !== "win32") return { available: false, distro: false, engine: false, running: false };
  const status = await wsl(["--status"], { quiet: true, timeoutMs: 20_000 });
  if (status.code !== 0) return { available: false, distro: false, engine: false, running: false };
  const list = await wsl(["-l", "-q"], { quiet: true });
  const distro = list.stdout.split(/\r?\n/).some((l) => l.trim() === DISTRO);
  if (!distro) return { available: true, distro: false, engine: false, running: false };
  const probe = await inDistro(
    "command -v dockerd >/dev/null && [ -x /usr/local/sbin/jalon-engine ] && echo installed; docker info >/dev/null 2>&1 && echo running",
    { quiet: true, timeoutMs: 30_000 },
  );
  return { available: true, distro: true, engine: probe.stdout.includes("installed"), running: probe.stdout.includes("running") };
}

export async function existingEngines() {
  const [docker, podman] = await Promise.all([detectRuntime("docker"), detectRuntime("podman")]);
  return { docker, podman };
}

// --- Plan ---------------------------------------------------------------------

export type PlannedAction = { id: string; title: string; detail: string; admin?: boolean; restart?: boolean };

export function jalonEnginePlan(state: WslState, options: { mirror: string; exposeLan: boolean; port: number }): PlannedAction[] {
  const actions: PlannedAction[] = [];
  if (!state.available) {
    actions.push({
      id: "wsl",
      title: "Turn on the Windows Subsystem for Linux (WSL 2)",
      detail:
        "A built-in Windows feature that runs a lightweight Linux virtual machine. Runs: wsl --install --no-distribution. Windows will ask for administrator approval and may need a restart.",
      admin: true,
      restart: true,
    });
  }
  if (!state.distro) {
    actions.push({
      id: "rootfs",
      title: `Download Alpine Linux ${ALPINE.version} (≈ 4 MB)`,
      detail: `From ${options.mirror}. The file is checked against its published SHA-256 fingerprint before use.`,
    });
    actions.push({
      id: "distro",
      title: `Create a Linux environment named “${DISTRO}”`,
      detail: `Stored in ${path.join(dataDir(), "wsl")}. Separate from any other Linux distribution on this computer. Removed completely when you uninstall.`,
    });
  }
  if (!state.engine) {
    actions.push({
      id: "engine",
      title: "Install the container engine inside it (≈ 150 MB)",
      detail: `Open-source Docker Engine and Compose from the Alpine Linux repositories (${options.mirror}). No Docker Desktop, no account.`,
    });
  }
  actions.push({
    id: "start-engine",
    title: "Start the container engine",
    detail: "Runs only inside the Jalon environment, as long as Jalon is in use.",
  });
  if (options.exposeLan) {
    actions.push({
      id: "lan",
      title: `Open port ${options.port} to your local network`,
      detail: `Adds a Windows port forwarding rule and a firewall rule named “Jalon”, so other computers can reach it. Requires administrator approval. Removed on uninstall.`,
      admin: true,
    });
  }
  return actions;
}

// --- Steps --------------------------------------------------------------------

async function elevated(command: string, args: string[]) {
  // Start-Process -Verb RunAs shows the standard Windows UAC prompt: nothing runs as admin silently.
  const quoted = args.map((a) => `'${a.replace(/'/g, "''")}'`).join(",");
  return exec(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `Start-Process -FilePath '${command}' -ArgumentList ${quoted} -Verb RunAs -Wait -WindowStyle Hidden`,
    ],
    { timeoutMs: 30 * 60_000 },
  );
}

export async function enableWsl() {
  log("action", "Turning on WSL 2 (administrator approval requested)");
  const r = await elevated("wsl.exe", ["--install", "--no-distribution"]);
  return r.code === 0;
}

export async function downloadRootfs(mirror: string): Promise<string> {
  const cache = path.join(dataDir(), "downloads");
  mkdirSync(cache, { recursive: true });
  const file = path.join(cache, ALPINE.file);
  const url = `${mirror.replace(/\/+$/, "")}/v${ALPINE.version.split(".").slice(0, 2).join(".")}/releases/x86_64/${ALPINE.file}`;
  if (!existsSync(file)) {
    log("action", `Downloading ${url}`);
    const res = await fetch(url, { signal: AbortSignal.timeout(5 * 60_000) });
    if (!res.ok || !res.body) throw new Error(`Download failed: HTTP ${res.status} from ${url}`);
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(file));
  }
  const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
  log("info", `SHA-256 ${digest}`);
  if (digest !== ALPINE.sha256) {
    rmSync(file, { force: true });
    throw new Error(`Integrity check failed for ${ALPINE.file}: expected ${ALPINE.sha256}, got ${digest}. The file was deleted.`);
  }
  log("info", "Fingerprint matches the published value ✔");
  return file;
}

export async function createDistro(rootfs: string) {
  log("action", `Creating the “${DISTRO}” Linux environment`);
  const target = path.join(dataDir(), "wsl");
  mkdirSync(target, { recursive: true });
  const r = await wsl(["--import", DISTRO, target, rootfs, "--version", "2"], { timeoutMs: 10 * 60_000 });
  if (r.code !== 0) throw new Error(`Could not create the Linux environment: ${(r.stdout + r.stderr).trim()}`);
}

const ENGINE_SCRIPT = `#!/bin/sh
# Starts the Jalon container engine if it is not running yet (installed by Jalon Setup).
if ! docker info >/dev/null 2>&1; then
  pgrep dockerd >/dev/null || (nohup dockerd >/var/log/dockerd.log 2>&1 &)
  for i in $(seq 1 60); do docker info >/dev/null 2>&1 && exit 0; sleep 1; done
  echo "dockerd did not start, see /var/log/dockerd.log" >&2
  exit 1
fi
`;

export async function installEngine(mirror: string) {
  log("action", "Installing Docker Engine and Compose from the Alpine repositories");
  const base = mirror.replace(/\/+$/, "");
  const branch = `v${ALPINE.version.split(".").slice(0, 2).join(".")}`;
  const script = [
    `printf '%s/%s/main\\n%s/%s/community\\n' '${base}' '${branch}' '${base}' '${branch}' > /etc/apk/repositories`,
    "apk add --no-cache docker docker-cli-compose",
    "mkdir -p /usr/local/sbin",
    // Base64 keeps the script byte-exact through sh -c quoting.
    `echo ${Buffer.from(ENGINE_SCRIPT).toString("base64")} | base64 -d > /usr/local/sbin/jalon-engine`,
    "chmod 755 /usr/local/sbin/jalon-engine",
    "docker --version && docker compose version",
  ].join(" && ");
  const r = await inDistro(script, { timeoutMs: 20 * 60_000 });
  if (r.code !== 0) throw new Error("Installing the container engine failed (see the journal for details).");
}

export async function startJalonEngine() {
  log("action", "Starting the container engine");
  const r = await inDistro("/usr/local/sbin/jalon-engine", { timeoutMs: 120_000 });
  if (r.code !== 0) throw new Error("The container engine did not start (see the journal).");
}

export async function exposeOnLan(port: number) {
  log("action", `Opening port ${port} to the local network (administrator approval requested)`);
  const cmd = [
    `netsh interface portproxy add v4tov4 listenport=${port} listenaddress=0.0.0.0 connectport=${port} connectaddress=127.0.0.1`,
    `netsh advfirewall firewall add rule name=Jalon dir=in action=allow protocol=TCP localport=${port}`,
  ].join(" & ");
  return (await elevated("cmd.exe", ["/c", cmd])).code === 0;
}

/** Removes everything the Jalon engine added to Windows. */
export async function removeJalonEngine(port?: number) {
  log("action", "Removing the Jalon Linux environment and its data");
  await wsl(["--unregister", DISTRO], { timeoutMs: 5 * 60_000 });
  rmSync(path.join(dataDir(), "wsl"), { recursive: true, force: true });
  rmSync(path.join(dataDir(), "downloads"), { recursive: true, force: true });
  if (port) {
    const rules = await exec("netsh", ["interface", "portproxy", "show", "v4tov4"], { quiet: true });
    if (rules.stdout.includes(String(port))) {
      log("action", "Removing the port forwarding and firewall rules (administrator approval requested)");
      await elevated("cmd.exe", [
        "/c",
        `netsh interface portproxy delete v4tov4 listenport=${port} listenaddress=0.0.0.0 & netsh advfirewall firewall delete rule name=Jalon`,
      ]);
    }
  }
}

/** Converts a Windows path for use inside the Jalon distribution (offline image import). */
export async function toDistroPath(windowsPath: string) {
  const r = await wsl(["-d", DISTRO, "-u", "root", "--", "wslpath", "-u", windowsPath], { quiet: true });
  return r.stdout.trim();
}
