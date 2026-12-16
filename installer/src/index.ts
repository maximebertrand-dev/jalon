import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, readSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import * as p from "@clack/prompts";
import pc from "picocolors";
// Bundled at build time from the repository root: one source of truth for the stack.
import composeTemplate from "../../compose.yaml";
import {
  defaultInstallDir,
  detectRuntime,
  findFreePort,
  isMac,
  isPortFree,
  isWindows,
  lanAddress,
  openBrowser,
  run,
  runInteractive,
  startDockerDesktop,
  waitFor,
  type Runtime,
  type RuntimeStatus,
} from "./system";

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === "string" ? __VERSION__ : "dev";
const DEFAULT_IMAGE = "ghcr.io/maximebertrand-dev/jalon";
const STATE_FILE = ".jalon-setup.json";

type State = {
  runtime: Runtime;
  port: number;
  url: string;
  image: string;
  tag: string;
  edition: "selfhosted" | "saas";
  installedAt: string;
};

// --- CLI arguments (everything is optional: missing answers are asked interactively) ---

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    yes: { type: "boolean", short: "y" },
    dir: { type: "string" },
    port: { type: "string" },
    url: { type: "string" },
    edition: { type: "string" },
    runtime: { type: "string" },
    image: { type: "string" },
    tag: { type: "string" },
    demo: { type: "boolean" },
    "no-demo": { type: "boolean" },
    "no-open": { type: "boolean" },
    "keep-data": { type: "boolean" },
    help: { type: "boolean", short: "h" },
    version: { type: "boolean", short: "v" },
  },
});

const HELP = `
${pc.bold("jalon-setup")} ${VERSION} — install and manage Jalon on this machine

${pc.bold("Usage")}
  jalon-setup                 interactive install, or management menu if already installed
  jalon-setup <command>       status | start | stop | restart | update | logs | open | uninstall

${pc.bold("Options")}
  -y, --yes                   accept defaults, no questions (automation)
      --dir <path>            install directory (default: ${defaultInstallDir()})
      --port <n>              host port (default: 3000 or the next free one)
      --url <url>             public URL (default: http://localhost:<port>)
      --edition <e>           selfhosted | saas (default: selfhosted)
      --runtime <r>           docker | podman (default: auto-detect)
      --image <repo>          image repository (default: ${DEFAULT_IMAGE})
      --tag <tag>             image tag (default: latest)
      --demo / --no-demo      load demo data
      --no-open               do not open the browser
      --keep-data             with uninstall: keep the database volume
  -h, --help                  show this help
`;

// --- Helpers -----------------------------------------------------------------

/** Launched by double-click (Explorer) rather than from a terminal: keep the window open before exiting. */
const doubleClicked =
  isWindows && process.stdin.isTTY && !process.env.PROMPT && !process.env.WT_SESSION && !process.env.TERM_PROGRAM;

function pauseThenExit(code: number): never {
  if (doubleClicked) {
    process.stdout.write("\nPress Enter to close this window.");
    try {
      readSync(0, Buffer.alloc(1), 0, 1, null);
    } catch {
      // stdin closed
    }
  }
  process.exit(code);
}

function bail(message: string, code = 1): never {
  p.cancel(message);
  pauseThenExit(code);
}

async function ask<T>(prompt: Promise<T>): Promise<Exclude<T, symbol>> {
  const value = await prompt;
  if (p.isCancel(value)) bail("Installation cancelled. Nothing was changed.", 0);
  return value as Exclude<T, symbol>;
}

const interactive = !flags.yes && process.stdin.isTTY;

function readState(dir: string): State | null {
  try {
    const raw = JSON.parse(readFileSync(path.join(dir, STATE_FILE), "utf8")) as State;
    // The runtime becomes the name of the executable we launch: never trust the file blindly.
    const runtime: Runtime | null = raw.runtime === "docker" ? "docker" : raw.runtime === "podman" ? "podman" : null;
    const port = validPort(raw.port);
    if (!runtime || port === null) return null;
    return { ...raw, runtime, port };
  } catch {
    return null;
  }
}

function compose(state: Pick<State, "runtime">, dir: string, args: string[], interactiveOutput = false) {
  if (interactiveOutput)
    return Promise.resolve({ code: runInteractive(state.runtime, ["compose", ...args], dir), stdout: "", stderr: "" });
  return run(state.runtime, ["compose", ...args], { cwd: dir });
}

/** Only a valid TCP port is ever placed in the readiness URL (the value comes from a local state file). */
function validPort(port: unknown): number | null {
  const n = Number(port);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : null;
}

async function isReady(rawPort: number) {
  const port = validPort(rawPort);
  if (port === null) return false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/ready`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

// --- Container runtime -------------------------------------------------------

async function ensureRuntime(preferred?: string): Promise<Runtime> {
  const s = p.spinner();
  s.start("Looking for Docker or Podman");
  const candidates: Runtime[] = preferred === "podman" ? ["podman"] : preferred === "docker" ? ["docker"] : ["docker", "podman"];
  let statuses: RuntimeStatus[] = await Promise.all(candidates.map(detectRuntime));
  let ready = statuses.find((r) => r.cli && r.compose && r.daemon);
  if (ready) {
    s.stop(`Found ${pc.bold(ready.runtime)} with Compose`);
    return ready.runtime;
  }

  const installed = statuses.find((r) => r.cli);
  if (installed && !installed.daemon) {
    s.stop(`${installed.runtime} is installed but its engine is not running`);
    if (installed.runtime === "docker" && (isWindows || isMac || interactive)) {
      const start = interactive ? await ask(p.confirm({ message: "Start Docker Desktop now?", initialValue: true })) : true;
      if (start && (await startDockerDesktop())) {
        s.start("Waiting for the Docker engine (this can take a minute)");
        const up = await waitFor(async () => (await detectRuntime("docker")).daemon, 180_000, 3000);
        if (up) {
          s.stop("Docker engine is running");
          return "docker";
        }
        s.error("Docker did not start in time");
      }
    }
    if (installed.runtime === "podman") {
      p.log.info(
        `Start Podman with ${pc.cyan("podman machine start")} (Windows/macOS) or ${pc.cyan("systemctl --user start podman.socket")} (Linux), then run jalon-setup again.`,
      );
    }
    bail("A running container engine is required.");
  }
  if (installed && !installed.compose) {
    s.stop(`${installed.runtime} is installed but the Compose plugin is missing`);
    p.log.info(
      installed.runtime === "docker"
        ? "Install the Docker Compose plugin: https://docs.docker.com/compose/install/"
        : `Install a Compose provider for Podman: ${pc.cyan("pip install podman-compose")} or Docker Compose.`,
    );
    bail("Compose is required.");
  }

  s.stop("No container engine found");
  await offerRuntimeInstall();
  statuses = await Promise.all(candidates.map(detectRuntime));
  ready = statuses.find((r) => r.cli && r.compose && r.daemon);
  if (ready) return ready.runtime;
  bail("Install finished? Open a new terminal (so PATH is refreshed), start the engine, and run jalon-setup again.");
}

async function offerRuntimeInstall() {
  p.note(
    [
      "Jalon runs in containers. You need one of:",
      `  • ${pc.bold("Docker Desktop")} — Windows, macOS, Linux`,
      `  • ${pc.bold("Podman")} — free, daemonless, rootless`,
    ].join("\n"),
    "Container engine required",
  );
  if (!interactive) return;
  if (isWindows) {
    const choice = await ask(
      p.select({
        message: "Install one with winget?",
        options: [
          { value: "Docker.DockerDesktop", label: "Docker Desktop", hint: "recommended" },
          { value: "RedHat.Podman-Desktop", label: "Podman Desktop" },
          { value: "skip", label: "No, I'll install it myself" },
        ],
      }),
    );
    if (choice !== "skip") {
      runInteractive("winget", ["install", "-e", "--id", choice, "--accept-package-agreements", "--accept-source-agreements"]);
      p.log.warn("Restart your session if Windows asks you to (WSL 2 setup), then launch Docker/Podman Desktop once.");
    }
  } else if (isMac) {
    const brew = (await run("sh", ["-c", "command -v brew"])).code === 0;
    if (brew && (await ask(p.confirm({ message: "Install Docker Desktop with Homebrew?", initialValue: true })))) {
      runInteractive("brew", ["install", "--cask", "docker"]);
      await startDockerDesktop();
    } else {
      p.log.info("Download Docker Desktop: https://www.docker.com/products/docker-desktop/");
    }
  } else if (
    await ask(p.confirm({ message: "Install Docker Engine with the official script (uses sudo)?", initialValue: true }))
  ) {
    runInteractive("sh", ["-c", 'curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker "$USER"']);
    p.log.warn("You may need to log out and back in for the docker group to apply.");
  }
}

// --- Image -------------------------------------------------------------------

async function ensureImage(runtime: Runtime, image: string, tag: string) {
  const ref = `${image}:${tag}`;
  if ((await run(runtime, ["image", "inspect", ref])).code === 0 && tag !== "latest") return;
  const s = p.spinner();
  s.start(`Downloading ${ref}`);
  let pull = await run(runtime, ["pull", ref]);
  if (pull.code === 0) return s.stop(`Image ${pc.bold(ref)} is ready`);
  if ((await run(runtime, ["image", "inspect", ref])).code === 0) return s.stop(`Using the local image ${ref} (offline)`);

  const denied = /denied|unauthorized|authentication required|not found/i.test(pull.stderr + pull.stdout);
  s.error(denied ? "The image requires authentication" : "Download failed");
  if (!denied || !interactive || !image.startsWith("ghcr.io/")) bail(pull.stderr.trim() || "Could not download the image.");

  p.note(
    "The Jalon repository is private: sign in to GitHub Container Registry with a token\nthat has the read:packages scope (https://github.com/settings/tokens).",
    "Registry login",
  );
  const username = await ask(p.text({ message: "GitHub username", validate: (v) => (v?.trim() ? undefined : "Required") }));
  const token = await ask(
    p.password({ message: "Personal access token (read:packages)", validate: (v) => (v?.trim() ? undefined : "Required") }),
  );
  const login = await run(runtime, ["login", "ghcr.io", "-u", username.trim(), "--password-stdin"], { input: token.trim() });
  if (login.code !== 0) bail(`Login failed: ${login.stderr.trim()}`);
  s.start(`Downloading ${ref}`);
  pull = await run(runtime, ["pull", ref]);
  if (pull.code !== 0) {
    s.error("Download failed");
    bail(pull.stderr.trim());
  }
  s.stop(`Image ${pc.bold(ref)} is ready`);
}

// --- Install -----------------------------------------------------------------

async function install(dir: string) {
  p.intro(`${pc.bgBlue(pc.white(" Jalon "))} ${pc.dim(`setup ${VERSION}`)}`);
  p.log.message("Project management & ticketing — this assistant installs and starts Jalon on this machine.");

  const runtime = await ensureRuntime(flags.runtime);

  const suggestedPort = flags.port ? Number(flags.port) : await findFreePort(3000);
  const port = interactive
    ? Number(
        await ask(
          p.text({
            message: "Port to use",
            initialValue: String(suggestedPort),
            validate: (v) =>
              Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) < 65536 ? undefined : "Enter a port between 1 and 65535",
          }),
        ),
      )
    : suggestedPort;
  if (!(await isPortFree(port))) {
    const next = await findFreePort(port + 1);
    if (!interactive) bail(`Port ${port} is already in use (try --port ${next}).`);
    p.log.warn(`Port ${port} is already in use.`);
    if (!(await ask(p.confirm({ message: `Use port ${next} instead?`, initialValue: true })))) bail("Pick another port.");
    return installWith(dir, runtime, next);
  }
  return installWith(dir, runtime, port);
}

async function installWith(dir: string, runtime: Runtime, port: number) {
  const lan = lanAddress();
  const edition =
    (flags.edition as State["edition"]) ??
    (interactive
      ? await ask(
          p.select({
            message: "How will Jalon be used?",
            options: [
              { value: "selfhosted" as const, label: "For my team", hint: "first visit creates the admin, sign-up closed" },
              { value: "saas" as const, label: "As a public service", hint: "open sign-up and landing page" },
            ],
          }),
        )
      : "selfhosted");

  let url = flags.url ?? `http://localhost:${port}`;
  if (interactive && !flags.url) {
    const options = [{ value: url, label: url, hint: "this computer only" }];
    if (lan)
      options.push({ value: `http://${lan}:${port}`, label: `http://${lan}:${port}`, hint: "reachable from your network" });
    options.push({ value: "custom", label: "Custom domain…", hint: "behind a reverse proxy" });
    const choice = await ask(p.select({ message: "Address people will use", options }));
    url =
      choice === "custom"
        ? await ask(
            p.text({
              message: "Public URL",
              placeholder: "https://projects.example.com",
              validate: (v) => (/^https?:\/\/.+/.test(v ?? "") ? undefined : "Start with http:// or https://"),
            }),
          )
        : choice;
  }

  const demo = flags["no-demo"]
    ? false
    : flags.demo
      ? true
      : interactive
        ? await ask(p.confirm({ message: "Load demo data (sample projects and tickets)?", initialValue: false }))
        : false;

  const image = flags.image ?? DEFAULT_IMAGE;
  const tag = flags.tag ?? "latest";

  if (interactive) {
    p.note(
      [
        `Directory  ${pc.cyan(dir)}`,
        `Engine     ${runtime}`,
        `Address    ${url}`,
        `Edition    ${edition === "saas" ? "public service" : "team (self-hosted)"}`,
        `Image      ${image}:${tag}`,
        `Demo data  ${demo ? "yes" : "no"}`,
      ].join("\n"),
      "Summary",
    );
    if (!(await ask(p.confirm({ message: "Install now?", initialValue: true })))) bail("Installation cancelled.", 0);
  }

  // A database volume left by an earlier install keeps its old password: reusing it without that .env fails.
  const envFile = path.join(dir, ".env");
  let hasPassword = false;
  try {
    hasPassword = /^POSTGRES_PASSWORD=/m.test(readFileSync(envFile, "utf8"));
  } catch {
    // no previous configuration
  }
  if (!hasPassword && (await run(runtime, ["volume", "inspect", "jalon_pgdata"])).code === 0) {
    p.log.warn("A Jalon database from a previous installation exists, but its configuration is gone.");
    const reset = interactive
      ? await ask(p.confirm({ message: "Delete the old data and start fresh?", initialValue: false }))
      : false;
    if (!reset) bail(`Reinstall in the original folder, or remove the old data: ${runtime} volume rm jalon_pgdata`);
    await run(runtime, ["rm", "-f", "jalon-web-1", "jalon-migrate-1", "jalon-postgres-1"]);
    await run(runtime, ["volume", "rm", "-f", "jalon_pgdata"]);
  }

  await ensureImage(runtime, image, tag);

  // Files: compose.yaml (from the repo), .env with fresh secrets, state for later management.
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "compose.yaml"), composeTemplate.replace(/^\s*build: \.\s*$/m, ""));
  const envPath = path.join(dir, ".env");
  // Read directly (no exists-then-read): avoids a time-of-check/time-of-use race.
  let existingEnv = "";
  try {
    existingEnv = readFileSync(envPath, "utf8");
  } catch {
    // first install
  }
  const password = /^POSTGRES_PASSWORD=(.+)$/m.exec(existingEnv)?.[1] ?? randomBytes(24).toString("base64url");
  writeFileSync(
    envPath,
    [
      "# Generated by jalon-setup. Edit, then run `jalon-setup restart`.",
      `POSTGRES_PASSWORD=${password}`,
      `JALON_PUBLIC_URL=${url}`,
      `JALON_EDITION=${edition}`,
      `JALON_PORT=${port}`,
      `JALON_IMAGE=${image}`,
      `JALON_TAG=${tag}`,
      "# SMTP_URL=smtps://user:password@smtp.example.com:465",
      "",
    ].join("\n"),
    { mode: 0o600 },
  );
  const state: State = { runtime, port, url, image, tag, edition, installedAt: new Date().toISOString() };
  writeFileSync(path.join(dir, STATE_FILE), JSON.stringify(state, null, 2));

  await startAndWait(state, dir);

  if (demo) {
    const s = p.spinner();
    s.start("Loading demo data");
    const seed = await compose(state, dir, ["run", "--rm", "web", "seed"]);
    if (seed.code === 0) s.stop("Demo data loaded");
    else s.error("Demo data could not be loaded (Jalon still works)");
  }

  const target = demo ? `${url}/login` : `${url}/setup`;
  p.note(
    [
      demo
        ? `Sign in with ${pc.bold("demo@jalon.dev")} / ${pc.bold("demo-password")}`
        : edition === "saas"
          ? "Create the first account: it becomes the platform administrator."
          : "The setup wizard creates your administrator account.",
      "",
      `${pc.dim("Manage this install any time:")}`,
      `  jalon-setup status · stop · start · update · logs · uninstall`,
      `${pc.dim("Files:")} ${dir}`,
      "",
      `${pc.dim("Connect Vigie:")} Project → Settings → Vigie integration`,
    ].join("\n"),
    "Jalon is running",
  );
  if (!flags["no-open"]) openBrowser(target);
  p.outro(`${pc.green("✔")} Open ${pc.underline(pc.cyan(target))}`);
}

async function startAndWait(state: State, dir: string) {
  const s = p.spinner();
  s.start("Starting Jalon (database, migrations, web)");
  const up = await compose(state, dir, ["up", "-d", "--remove-orphans"]);
  if (up.code !== 0) {
    s.error("Containers failed to start");
    p.log.error(up.stderr.trim().split("\n").slice(-15).join("\n"));
    bail(`See ${pc.cyan("jalon-setup logs")} for details.`);
  }
  s.message("Waiting for Jalon to be ready");
  const ok = await waitFor(() => isReady(state.port), 180_000, 2000);
  if (!ok) {
    s.error("Jalon did not become ready in 3 minutes");
    const logs = await compose(state, dir, ["logs", "--tail", "30"]);
    p.log.error(logs.stdout.trim() || logs.stderr.trim());
    bail("Fix the issue above, then run jalon-setup start.");
  }
  s.stop(`Jalon is up on port ${state.port}`);
}

// --- Management --------------------------------------------------------------

async function status(state: State, dir: string) {
  const ps = await compose(state, dir, ["ps", "--format", "{{.Service}}\t{{.State}}\t{{.Status}}"]);
  const ready = await isReady(state.port);
  p.note(
    [
      `Address  ${state.url}  ${ready ? pc.green("● ready") : pc.red("● not responding")}`,
      `Image    ${state.image}:${state.tag}`,
      `Engine   ${state.runtime}`,
      "",
      ...(ps.stdout.trim()
        ? ps.stdout
            .trim()
            .split("\n")
            .map((l) => `  ${l.replace(/\t/g, "  ")}`)
        : ["  no container running"]),
    ].join("\n"),
    "Status",
  );
}

async function manage(dir: string, state: State, command?: string) {
  const action =
    command ??
    (await ask(
      p.select({
        message: `Jalon is installed in ${dir}. What do you want to do?`,
        options: [
          { value: "open", label: "Open Jalon in the browser" },
          { value: "status", label: "Status" },
          { value: "start", label: "Start" },
          { value: "stop", label: "Stop" },
          { value: "restart", label: "Restart" },
          { value: "update", label: "Update to the latest version" },
          { value: "logs", label: "Show logs" },
          { value: "reinstall", label: "Reconfigure (keeps data)" },
          { value: "uninstall", label: "Uninstall" },
          { value: "exit", label: "Exit" },
        ],
      }),
    ));

  switch (action) {
    case "open":
      openBrowser(state.url);
      return p.outro(`Opening ${state.url}`);
    case "status":
      await status(state, dir);
      return p.outro("");
    case "start":
      await startAndWait(state, dir);
      return p.outro(`Running on ${state.url}`);
    case "stop": {
      const s = p.spinner();
      s.start("Stopping Jalon");
      await compose(state, dir, ["stop"]);
      s.stop("Jalon stopped (data kept)");
      return p.outro("");
    }
    case "restart":
      await compose(state, dir, ["down"]);
      await startAndWait(state, dir);
      return p.outro(`Running on ${state.url}`);
    case "update": {
      await ensureImage(state.runtime, state.image, state.tag === "latest" ? "latest" : state.tag);
      await startAndWait(state, dir);
      return p.outro("Jalon is up to date. Migrations ran automatically.");
    }
    case "logs":
      await compose(state, dir, ["logs", "--tail", "200", ...(interactive ? ["-f"] : [])], true);
      return;
    case "reinstall":
      return install(dir);
    case "uninstall": {
      const keep =
        flags["keep-data"] ??
        (interactive
          ? await ask(
              p.confirm({ message: "Keep the database (projects and tickets) for a later reinstall?", initialValue: true }),
            )
          : true);
      if (
        interactive &&
        !keep &&
        !(await ask(p.confirm({ message: pc.red("Delete ALL Jalon data permanently?"), initialValue: false })))
      ) {
        return p.outro("Nothing was deleted.");
      }
      const s = p.spinner();
      s.start("Removing Jalon");
      await compose(state, dir, ["down", ...(keep ? [] : ["-v"])]);
      for (const f of [STATE_FILE, "compose.yaml", ...(keep ? [] : [".env"])]) rmSync(path.join(dir, f), { force: true });
      s.stop(keep ? "Jalon removed, database kept" : "Jalon and its data removed");
      return p.outro("Goodbye 👋");
    }
    default:
      return p.outro("Bye");
  }
}

// --- Entry point -------------------------------------------------------------

async function main() {
  if (flags.help) return console.log(HELP);
  if (flags.version) return console.log(VERSION);
  const dir = path.resolve(flags.dir ?? defaultInstallDir());
  const command = positionals[0];
  const state = readState(dir);

  if (command && command !== "install") {
    if (!state) bail(`Jalon is not installed in ${dir}. Run jalon-setup without arguments to install it.`);
    p.intro(`${pc.bgBlue(pc.white(" Jalon "))} ${pc.dim(command)}`);
    return manage(dir, state, command);
  }
  if (state && command !== "install") {
    p.intro(`${pc.bgBlue(pc.white(" Jalon "))} ${pc.dim(`setup ${VERSION}`)}`);
    if (!interactive) return manage(dir, state, "status");
    return manage(dir, state);
  }
  return install(dir);
}

main()
  .then(() => pauseThenExit(0))
  .catch((err) => {
    p.log.error(err instanceof Error ? (err.stack ?? err.message) : String(err));
    pauseThenExit(1);
  });
