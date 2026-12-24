import path from 'node:path'
import type { Diagnostic } from '../../shared/contracts'

function normalizeFile(projectRoot: string, rawFile: string, cwd: string): string | undefined {
  const value = rawFile.trim().replace(/^['"]|['"]$/g, '')
  const absolute = path.isAbsolute(value) ? value : path.resolve(cwd, value)
  const relative = path.relative(projectRoot, absolute)
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return undefined
  }
  return relative.split(path.sep).join('/')
}

export function parseLatexDiagnostics(log: string, projectRoot: string, cwd = projectRoot): Diagnostic[] {
  const diagnostics: Diagnostic[] = []
  const seen = new Set<string>()
  const lines = log.split(/\r?\n/)

  const push = (item: Diagnostic) => {
    const key = `${item.severity}:${item.file ?? ''}:${item.line ?? 0}:${item.message}`
    if (!seen.has(key)) {
      seen.add(key)
      diagnostics.push(item)
    }
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim()
    const fileLine = line.match(/^(.+?\.(?:tex|sty|cls|bib)):(\d+):\s*(.+)$/i)
    if (fileLine) {
      const message = fileLine[3].trim()
      push({
        severity: /warning/i.test(message) ? 'warning' : 'error',
        file: normalizeFile(projectRoot, fileLine[1], cwd),
        line: Number(fileLine[2]),
        message,
      })
      continue
    }

    if (line.startsWith('! ')) {
      let lineNumber: number | undefined
      for (let lookahead = index + 1; lookahead < Math.min(lines.length, index + 6); lookahead += 1) {
        const match = lines[lookahead].match(/^l\.(\d+)/)
        if (match) {
          lineNumber = Number(match[1])
          break
        }
      }
      push({ severity: 'error', message: line.slice(2).trim(), line: lineNumber })
      continue
    }

    if (/^(?:LaTeX|Package .+?) Warning:/i.test(line)) {
      const lineMatch = line.match(/on input line (\d+)/i)
      push({
        severity: 'warning',
        message: line,
        line: lineMatch ? Number(lineMatch[1]) : undefined,
      })
    }
  }

  return diagnostics.slice(0, 200)
}
