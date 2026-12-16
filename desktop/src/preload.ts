import { contextBridge, ipcRenderer } from "electron";

// The only bridge between the UI and the system: a fixed list of operations.
contextBridge.exposeInMainWorld("jalon", {
  env: () => ipcRenderer.invoke("env"),
  plan: (options: unknown) => ipcRenderer.invoke("plan", options),
  portFree: (port: number) => ipcRenderer.invoke("portFree", port),
  status: (dir: string) => ipcRenderer.invoke("status", dir),
  install: (options: unknown) => ipcRenderer.invoke("install", options),
  login: (engine: string, user: string, token: string) => ipcRenderer.invoke("login", engine, user, token),
  lifecycle: (dir: string, action: string, options?: unknown) => ipcRenderer.invoke("lifecycle", dir, action, options),
  backup: (dir: string) => ipcRenderer.invoke("backup", dir),
  logs: (dir: string) => ipcRenderer.invoke("logs", dir),
  journal: () => ipcRenderer.invoke("journal"),
  openJournal: () => ipcRenderer.invoke("openJournal"),
  open: (url: string) => ipcRenderer.invoke("open", url),
  openFolder: (dir: string) => ipcRenderer.invoke("openFolder", dir),
  pickFolder: (current: string) => ipcRenderer.invoke("pickFolder", current),
  pickImageFile: () => ipcRenderer.invoke("pickImageFile"),
  version: () => ipcRenderer.invoke("version"),
  onProgress: (cb: (e: unknown) => void) => ipcRenderer.on("progress", (_e, data) => cb(data)),
  onLog: (cb: (e: unknown) => void) => ipcRenderer.on("log", (_e, data) => cb(data)),
});
