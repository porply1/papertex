import { describe, expect, it } from 'vitest'
import type { CompilerInfo } from '../../shared/contracts'
import { chooseEngine, resolveCompilerDependencies } from './compiler'

function detected(...installed: CompilerInfo['id'][]): CompilerInfo[] {
  const ids: CompilerInfo['id'][] = ['latexmk', 'xelatex', 'pdflatex', 'tectonic']
  return resolveCompilerDependencies(ids.map((id) => ({ id, label: id, available: installed.includes(id) })))
}

describe('PaperTeX compiler selection', () => {
  it('does not offer standalone latexmk because PaperTeX invokes it with -xelatex', () => {
    const compilers = detected('latexmk')
    expect(compilers[0]).toMatchObject({ available: false, unavailableReason: expect.stringContaining('XeLaTeX') })
    expect(chooseEngine('auto', compilers)).toBeNull()
    expect(chooseEngine('latexmk', compilers)).toBeNull()
  })

  it('falls back to an available engine without changing an explicit choice', () => {
    const compilers = detected('latexmk', 'pdflatex', 'tectonic')
    expect(chooseEngine('auto', compilers)).toBe('pdflatex')
    expect(chooseEngine('tectonic', compilers)).toBe('tectonic')
    expect(chooseEngine('xelatex', compilers)).toBeNull()
  })

  it('prefers latexmk when its XeLaTeX dependency is present', () => {
    expect(chooseEngine('auto', detected('latexmk', 'xelatex', 'pdflatex'))).toBe('latexmk')
    expect(chooseEngine('auto', detected('xelatex'))).toBe('xelatex')
  })

  it('does not claim latexmk was found on a machine without TeX', () => {
    const compilers = detected()
    expect(compilers[0].unavailableReason).toBeUndefined()
    expect(chooseEngine('auto', compilers)).toBeNull()
  })
})
