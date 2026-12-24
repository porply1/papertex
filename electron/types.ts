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
  platform: NodeJS.Platform
  appVersion: string
}

export interface Diagnostic {
  severity: 'error' | 'warning'
  message: string
  file?: string
  line?: number
}

export interface CompileRequest {
  path: string
  engine: 'auto' | 'latexmk' | 'xelatex' | 'pdflatex' | 'tectonic'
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
