import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseLatexDiagnostics } from './diagnostics'

describe('parseLatexDiagnostics', () => {
  it('extracts file-line errors and normalizes the project path', () => {
    const root = path.resolve('/tmp/papertex-paper')
    const log = `${path.join(root, 'chapters', 'intro.tex')}:18: Undefined control sequence.
LaTeX Warning: Citation \`missing\' on input line 25 undefined.`
    expect(parseLatexDiagnostics(log, root)).toEqual([
      {
        severity: 'error',
        file: 'chapters/intro.tex',
        line: 18,
        message: 'Undefined control sequence.',
      },
      {
        severity: 'warning',
        line: 25,
        message: "LaTeX Warning: Citation `missing' on input line 25 undefined.",
      },
    ])
  })

  it('extracts classic TeX errors with their following line number', () => {
    const diagnostics = parseLatexDiagnostics('! Missing $ inserted.\nl.42 bad text', '/tmp/project')
    expect(diagnostics[0]).toMatchObject({ severity: 'error', line: 42, message: 'Missing $ inserted.' })
  })

  it('does not expose a file outside the project', () => {
    const diagnostics = parseLatexDiagnostics('/etc/secret.tex:7: bad configuration', '/tmp/project')
    expect(diagnostics[0].file).toBeUndefined()
  })
})
