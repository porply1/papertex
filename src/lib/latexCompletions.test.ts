import { describe, expect, it } from 'vitest'
import { latexCompletions } from './latexCompletions'

function complete(line: string, column = line.length + 1) {
  const [item] = latexCompletions(line, column)
  if (!item) return line
  return line.slice(0, item.startColumn - 1) + item.insertText + line.slice(item.endColumn - 1)
}

describe('LaTeX command completions', () => {
  it('replaces exactly one command including its leading slash', () => {
    expect(complete('中文 \\sec')).toBe('中文 \\section{$1}$0')
    expect(complete('\\frac')).toBe('\\frac{$1}{$2}$0')
    expect(complete('\\\\\\ref')).toBe('\\\\\\ref{$1}$0')
  })

  it('keeps existing arguments and closes a partially typed environment once', () => {
    expect(complete('\\sec{Intro}', 5)).toBe('\\section{Intro}')
    expect(complete('\\begin{equ}', 11)).toBe('\\begin{equation}\n\t$1\n\\end{equation}$0')
  })

  it('does not turn plain input, line breaks or comments into commands', () => {
    for (const line of ['', 'sec', 'text', '\\\\sec', '% \\sec', '\\\\% \\frac', '\\unknown']) {
      expect(latexCompletions(line, line.length + 1)).toEqual([])
    }
    expect(complete('\\% \\sec')).toBe('\\% \\section{$1}$0')
    expect(complete('\\section', 4)).toBe('\\section')
  })
})
