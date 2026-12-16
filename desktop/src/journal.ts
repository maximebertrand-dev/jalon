import { appendFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** Where Jalon Setup keeps its own files (engine disk, downloads, journal). */
export function dataDir() {
  if (process.platform === "win32")
    return path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "Jalon");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "Jalon");
  return path.join(process.env.XDG_DATA_HOME ?? path.join(os.homedir(), ".local", "share"), "jalon");
}

export const journalFile = () => path.join(dataDir(), "jalon-setup.log");

export type LogLine = { at: string; kind: "action" | "command" | "output" | "info" | "error"; text: string };
type Listener = (line: LogLine) => void;
const listeners = new Set<Listener>();

export function onLog(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Every change made to the machine goes through here: shown live in the UI and
 * appended to a plain-text journal the user can open at any time.
 */
export function log(kind: LogLine["kind"], text: string) {
  const line: LogLine = { at: new Date().toISOString(), kind, text: text.replace(/\u0000/g, "").trimEnd() };
  if (!line.text) return;
  try {
    mkdirSync(dataDir(), { recursive: true });
    appendFileSync(journalFile(), `${line.at} [${kind}] ${line.text}\n`);
  } catch {
    // The journal must never break an installation.
  }
  for (const l of listeners) l(line);
}

/** Masks secrets before they reach the journal or the screen. */
export function redact(args: string[]) {
  return args.map((a) => (/^(POSTGRES_PASSWORD|.*TOKEN)=/i.test(a) ? a.replace(/=.*/, "=••••") : a));
}
