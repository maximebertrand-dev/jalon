import { contextBridge, ipcRenderer } from "electron";

// The only bridge between the UI and the system: a fixed list of operations.
contextBridge.exposeInMainWorld("jalon", {
  env: () => ipcRenderer.invoke("env"),
  startEngine: () => ipcRenderer.invoke("startEngine"),
  installEngine: (kind: string) => ipcRenderer.invoke("installEngine", kind),
  portFree: (port: number) => ipcRenderer.invoke("portFree", port),
  status: (dir: string) => ipcRenderer.invoke("status", dir),
  install: (options: unknown) => ipcRenderer.invoke("install", options),
  login: (runtime: string, user: string, token: string) => ipcRenderer.invoke("login", runtime, user, token),
  lifecycle: (dir: string, action: string, options?: unknown) => ipcRenderer.invoke("lifecycle", dir, action, options),
  logs: (dir: string) => ipcRenderer.invoke("logs", dir),
  open: (url: string) => ipcRenderer.invoke("open", url),
  openFolder: (dir: string) => ipcRenderer.invoke("openFolder", dir),
  pickFolder: (current: string) => ipcRenderer.invoke("pickFolder", current),
  version: () => ipcRenderer.invoke("version"),
  onProgress: (cb: (e: unknown) => void) => ipcRenderer.on("progress", (_e, data) => cb(data)),
});
