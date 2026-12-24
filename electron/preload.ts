import { contextBridge, ipcRenderer } from 'electron'
import type { MenuAction, PaperTeXApi } from '../shared/contracts'

const api: PaperTeXApi = {
  getInitialState: () => ipcRenderer.invoke('app:initial-state'),
  openProject: () => ipcRenderer.invoke('project:open'),
  createProject: (template) => ipcRenderer.invoke('project:create', template),
  refreshProject: () => ipcRenderer.invoke('project:refresh'),
  exportProjectZip: () => ipcRenderer.invoke('project:export-zip'),
  revealProject: () => ipcRenderer.invoke('project:reveal'),
  readTextFile: (filePath) => ipcRenderer.invoke('file:read-text', filePath),
  writeTextFile: (filePath, content, expected) => ipcRenderer.invoke('file:write-text', filePath, content, expected),
  readAsset: (filePath) => ipcRenderer.invoke('file:read-asset', filePath),
  createEntry: (parentPath, name, kind) => ipcRenderer.invoke('file:create', parentPath, name, kind),
  renameEntry: (filePath, newName) => ipcRenderer.invoke('file:rename', filePath, newName),
  deleteEntry: (filePath) => ipcRenderer.invoke('file:delete', filePath),
  importFiles: (targetPath) => ipcRenderer.invoke('file:import', targetPath),
  revealFile: (filePath) => ipcRenderer.invoke('file:reveal', filePath),
  detectCompilers: () => ipcRenderer.invoke('compiler:detect'),
  compile: (request) => ipcRenderer.invoke('compiler:run', request),
  stopCompile: () => ipcRenderer.invoke('compiler:stop'),
  savePdf: () => ipcRenderer.invoke('compiler:save-pdf'),
  finishPendingClose: (saved) => ipcRenderer.send('app:finish-pending-close', saved),
  onMenuAction: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: MenuAction) => callback(action)
    ipcRenderer.on('menu:action', listener)
    return () => ipcRenderer.removeListener('menu:action', listener)
  },
}

contextBridge.exposeInMainWorld('papertex', api)
