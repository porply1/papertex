export type FileNodeKind = 'file' | 'directory'

export interface FileNode {
  name: string
  path: string
  kind: FileNodeKind
  children?: FileNode[]
  size?: number
}

export interface ProjectInfo {
  name: string
  path: string
}

export interface CompilerInfo {
  id: 'latexmk' | 'xelatex' | 'pdflatex' | 'tectonic'
  label: string
  available: boolean
  unavailableReason?: string
  version?: string
}

export interface ProjectSnapshot {
  project: ProjectInfo
  tree: FileNode[]
}

export interface InitialState {
  project: ProjectInfo | null
  tree: FileNode[]
  compilers: CompilerInfo[]
  platform: 'aix' | 'android' | 'darwin' | 'freebsd' | 'haiku' | 'linux' | 'openbsd' | 'sunos' | 'win32' | 'cygwin' | 'netbsd'
  appVersion: string
}

export interface Diagnostic {
  severity: 'error' | 'warning'
  message: string
  file?: string
  line?: number
}

export type CompileEngine = 'auto' | CompilerInfo['id']

export interface CompileRequest {
  path: string
  engine: CompileEngine
}

export interface CompileResult {
  success: boolean
  canceled?: boolean
  engine?: string
  log: string
  durationMs: number
  pdfBase64?: string
  diagnostics: Diagnostic[]
  message?: string
}

export interface AssetResult {
  mime: string
  dataUrl: string
}

export type MenuAction =
  | 'new-project'
  | 'open-project'
  | 'save'
  | 'compile'
  | 'save-pdf'
  | 'refresh'
  | 'toggle-theme'

export interface PaperTeXApi {
  getInitialState: () => Promise<InitialState>
  openProject: () => Promise<ProjectSnapshot | null>
  createProject: (template: 'chinese' | 'english') => Promise<ProjectSnapshot | null>
  refreshProject: () => Promise<ProjectSnapshot>
  exportProjectZip: () => Promise<string | null>
  revealProject: () => Promise<void>
  readTextFile: (path: string) => Promise<string>
  writeTextFile: (path: string, content: string, expected: string) => Promise<string | null>
  readAsset: (path: string) => Promise<AssetResult>
  createEntry: (parentPath: string, name: string, kind: FileNodeKind) => Promise<ProjectSnapshot>
  renameEntry: (path: string, newName: string) => Promise<ProjectSnapshot>
  deleteEntry: (path: string) => Promise<ProjectSnapshot>
  importFiles: (targetPath: string) => Promise<ProjectSnapshot | null>
  revealFile: (path: string) => Promise<void>
  detectCompilers: () => Promise<CompilerInfo[]>
  compile: (request: CompileRequest) => Promise<CompileResult>
  stopCompile: () => Promise<boolean>
  savePdf: () => Promise<string | null>
  finishPendingClose: (saved: boolean) => void
  onMenuAction: (callback: (action: MenuAction) => void) => () => void
}
