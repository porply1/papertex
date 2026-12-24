import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import type { FileNode } from '../../shared/contracts'

const IGNORED_NAMES = new Set([
  '.git',
  '.svn',
  '.hg',
  '.DS_Store',
  'Thumbs.db',
  'node_modules',
  'dist',
  'dist-electron',
  'release',
])
const IGNORED_SUFFIXES = [
  '.aux',
  '.bbl',
  '.bcf',
  '.blg',
  '.fdb_latexmk',
  '.fls',
  '.lof',
  '.log',
  '.lot',
  '.out',
  '.run.xml',
  '.synctex.gz',
  '.toc',
]

export function toRelative(root: string, absolute: string): string {
  return path.relative(root, absolute).split(path.sep).join('/')
}

function shouldIgnore(name: string): boolean {
  if (IGNORED_NAMES.has(name)) return true
  return IGNORED_SUFFIXES.some((suffix) => name.endsWith(suffix))
}

export async function readTree(root: string, directory = root, depth = 0): Promise<FileNode[]> {
  if (depth > 30) return []
  const entries = await readdir(directory, { withFileTypes: true })
  const nodes: FileNode[] = []

  for (const entry of entries) {
    if (shouldIgnore(entry.name) || entry.isSymbolicLink()) continue
    const absolute = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: toRelative(root, absolute),
        kind: 'directory',
        children: await readTree(root, absolute, depth + 1),
      })
    } else if (entry.isFile()) {
      const fileStat = await stat(absolute)
      nodes.push({
        name: entry.name,
        path: toRelative(root, absolute),
        kind: 'file',
        size: fileStat.size,
      })
    }
  }

  return nodes.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1
    return a.name.localeCompare(b.name, 'zh-CN', { numeric: true })
  })
}
