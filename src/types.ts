import type { PaperTeXApi } from '../shared/contracts'

export type * from '../shared/contracts'

export interface EditorTab {
  path: string
  name: string
  kind: 'text' | 'image' | 'unsupported'
  content: string
  savedContent?: string
  mime?: string
  dirty: boolean
}

declare global {
  interface Window {
    papertex: PaperTeXApi
  }
}
