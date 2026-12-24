import 'monaco-editor/editor/contrib/suggest/browser/suggestController.js'
import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor/editor/editor.api.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'

interface MonacoEnvironmentShape {
  getWorker: () => Worker
}

;(self as unknown as { MonacoEnvironment: MonacoEnvironmentShape }).MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
}

monaco.languages.register({ id: 'latex', aliases: ['LaTeX', 'latex'], extensions: ['.tex', '.sty', '.cls', '.bst'] })
monaco.languages.setMonarchTokensProvider('latex', {
  defaultToken: '',
  tokenizer: {
    root: [
      [/%.*$/, 'comment'],
      [/\\(?:begin|end)(?=\s*\{)/, 'keyword.control'],
      [/\\(?:documentclass|usepackage|title|author|date|maketitle|bibliography|bibliographystyle)\b/, 'keyword'],
      [/\\(?:section|subsection|subsubsection|paragraph|chapter|part)\*?\b/, 'type.identifier'],
      [/\\(?:cite|citep|citet|ref|eqref|label|href|url)\b/, 'tag'],
      [/\\[a-zA-Z@]+\*?/, 'keyword.latex'],
      [/\\./, 'keyword.latex'],
      [/\$\$/, { token: 'string', next: '@displayMath' }],
      [/\$/, { token: 'string', next: '@inlineMath' }],
      [/[{}\[\]()]/, '@brackets'],
      [/\d+(?:\.\d+)?/, 'number'],
    ],
    inlineMath: [
      [/\\[a-zA-Z]+/, 'keyword'],
      [/\$/, { token: 'string', next: '@pop' }],
      [/[^$]+/, 'string'],
    ],
    displayMath: [
      [/\\[a-zA-Z]+/, 'keyword'],
      [/\$\$/, { token: 'string', next: '@pop' }],
      [/[^$]+/, 'string'],
    ],
  },
})

monaco.languages.register({ id: 'bibtex', aliases: ['BibTeX', 'bibtex'], extensions: ['.bib'] })
monaco.languages.setMonarchTokensProvider('bibtex', {
  tokenizer: {
    root: [
      [/%.*$/, 'comment'],
      [/@[a-zA-Z]+/, 'keyword'],
      [/\b(?:author|title|journal|booktitle|year|volume|number|pages|doi|url)\b(?=\s*=)/, 'type.identifier'],
      [/[{}(),=]/, '@brackets'],
      [/"/, { token: 'string.quote', next: '@quoted' }],
      [/\d+/, 'number'],
    ],
    quoted: [
      [/[^"\\]+/, 'string'],
      [/\\./, 'string.escape'],
      [/"/, { token: 'string.quote', next: '@pop' }],
    ],
  },
})

loader.config({ monaco })

export { monaco }
