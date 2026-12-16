import path from "node:path";
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from "electron";
import * as core from "./core";
import { journalFile, onLog } from "./journal";

// One window only: launching the app again focuses the existing one.
if (!app.requestSingleInstanceLock()) app.quit();

let win: BrowserWindow | null = null;

function createWindow() {
  win = new BrowserWindow({
    width: 920,
    height: 680,
    minWidth: 760,
    minHeight: 560,
    title: "Jalon Setup",
    backgroundColor: "#0f1020",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
  win.once("ready-to-show", () => win?.show());
  // Links open in the default browser, never inside the installer.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
}

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});
app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());

const progress = (event: Parameters<core.Progress>[0]) => win?.webContents.send("progress", event);
// Every command and its output is streamed to the UI (and written to the journal file).
onLog((line) => win?.webContents.send("log", line));

ipcMain.handle("env", () => core.environment());
ipcMain.handle("plan", (_e, options: core.InstallOptions) => core.plan(options));
ipcMain.handle("portFree", (_e, port: number) => core.portFree(port));
ipcMain.handle("status", (_e, dir: string) => core.status(dir));
ipcMain.handle("install", (_e, options: core.InstallOptions) => core.install(options, progress));
ipcMain.handle("login", (_e, engine: core.EngineKind, user: string, token: string) => core.registryLogin(engine, user, token));
ipcMain.handle("lifecycle", (_e, dir: string, action: "start" | "stop" | "restart" | "update" | "uninstall", options) =>
  core.lifecycle(dir, action, options, progress),
);
ipcMain.handle("backup", (_e, dir: string) => core.backup(dir));
ipcMain.handle("logs", (_e, dir: string) => core.logs(dir));
ipcMain.handle("journal", () => core.readJournal());
ipcMain.handle("openJournal", () => shell.openPath(journalFile()));
ipcMain.handle("open", (_e, url: string) => (/^https?:\/\//.test(url) ? shell.openExternal(url) : undefined));
ipcMain.handle("openFolder", (_e, dir: string) => shell.openPath(dir));
ipcMain.handle("pickFolder", async (_e, current: string) => {
  const r = await dialog.showOpenDialog(win!, { defaultPath: current, properties: ["openDirectory", "createDirectory"] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle("pickImageFile", async () => {
  const r = await dialog.showOpenDialog(win!, {
    title: "Jalon image archive (offline install)",
    filters: [{ name: "Image archive", extensions: ["tar", "gz", "tgz"] }],
    properties: ["openFile"],
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle("version", () => app.getVersion());
