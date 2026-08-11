import type { FileNode } from '../types'

const TEXT_EXTENSIONS = new Set([
  'tex',
  'bib',
  'sty',
  'cls',
  'bst',
  'txt',
  'md',
  'csv',
  'tsv',
  'json',
  'yaml',
  'yml',
  'xml',
  'eps',
])

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'])

export function extension(filePath: string): string {
  const name = filePath.split('/').pop() ?? ''
  const dot = name.lastIndexOf('.')
  return dot > -1 ? name.slice(dot + 1).toLowerCase() : ''
}

export function isTextFile(filePath: string): boolean {
  return TEXT_EXTENSIONS.has(extension(filePath))
}

export function isImageFile(filePath: string): boolean {
  return IMAGE_EXTENSIONS.has(extension(filePath))
}

export function languageForFile(filePath: string): string {
  const ext = extension(filePath)
  const languageMap: Record<string, string> = {
    tex: 'latex',
    sty: 'latex',
    cls: 'latex',
    bst: 'latex',
    bib: 'bibtex',
    md: 'markdown',
    json: 'json',
    yaml: 'yaml',
    yml: 'yaml',
    xml: 'xml',
    csv: 'plaintext',
    tsv: 'plaintext',
  }
  return languageMap[ext] ?? 'plaintext'
}

export function flattenFiles(nodes: FileNode[]): FileNode[] {
  const result: FileNode[] = []
  const visit = (items: FileNode[]) => {
    for (const item of items) {
      if (item.kind === 'file') result.push(item)
      else if (item.children) visit(item.children)
    }
  }
  visit(nodes)
  return result
}

export function parentPath(filePath: string): string {
  const segments = filePath.split('/')
  segments.pop()
  return segments.join('/')
}

export function baseName(filePath: string): string {
  return filePath.split('/').pop() ?? filePath
}
