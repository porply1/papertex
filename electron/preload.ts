import { contextBridge, ipcRenderer } from 'electron'
import type {
  AssetResult,
  CompileRequest,
  CompileResult,
  CompilerInfo,
  InitialState,
  MenuAction,
  ProjectSnapshot,
} from './types'

export interface PaperTeXApi {
  getInitialState: () => Promise<InitialState>
  openProject: () => Promise<ProjectSnapshot | null>
  createProject: (template: 'chinese' | 'english') => Promise<ProjectSnapshot | null>
  refreshProject: () => Promise<ProjectSnapshot>
  exportProjectZip: () => Promise<string | null>
  revealProject: () => Promise<void>
  readTextFile: (path: string) => Promise<string>
  writeTextFile: (path: string, content: string) => Promise<void>
  readAsset: (path: string) => Promise<AssetResult>
  createEntry: (parentPath: string, name: string, kind: 'file' | 'directory') => Promise<ProjectSnapshot>
  renameEntry: (path: string, newName: string) => Promise<ProjectSnapshot>
  deleteEntry: (path: string) => Promise<ProjectSnapshot>
  importFiles: (targetPath: string) => Promise<ProjectSnapshot | null>
  revealFile: (path: string) => Promise<void>
  detectCompilers: () => Promise<CompilerInfo[]>
  compile: (request: CompileRequest) => Promise<CompileResult>
  stopCompile: () => Promise<boolean>
  savePdf: () => Promise<string | null>
  onMenuAction: (callback: (action: MenuAction) => void) => () => void
}

const api: PaperTeXApi = {
  getInitialState: () => ipcRenderer.invoke('app:initial-state'),
  openProject: () => ipcRenderer.invoke('project:open'),
  createProject: (template) => ipcRenderer.invoke('project:create', template),
  refreshProject: () => ipcRenderer.invoke('project:refresh'),
  exportProjectZip: () => ipcRenderer.invoke('project:export-zip'),
  revealProject: () => ipcRenderer.invoke('project:reveal'),
  readTextFile: (filePath) => ipcRenderer.invoke('file:read-text', filePath),
  writeTextFile: (filePath, content) => ipcRenderer.invoke('file:write-text', filePath, content),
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
  onMenuAction: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: MenuAction) => callback(action)
    ipcRenderer.on('menu:action', listener)
    return () => ipcRenderer.removeListener('menu:action', listener)
  },
}

contextBridge.exposeInMainWorld('papertex', api)
