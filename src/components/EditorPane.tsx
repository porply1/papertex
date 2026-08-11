import Editor, { type OnMount } from '@monaco-editor/react'
import { Braces, FileImage, FileText, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { languageForFile } from '../lib/files'
import { monaco } from '../monaco'
import type { Diagnostic, EditorTab } from '../types'

interface EditorPaneProps {
  tabs: EditorTab[]
  activePath: string | null
  theme: 'light' | 'dark'
  diagnostics: Diagnostic[]
  rootDocument: string
  jumpTarget: { path: string; line: number; nonce: number } | null
  onActivate: (path: string) => void
  onClose: (path: string) => void
  onChange: (path: string, content: string) => void
  onCursorChange: (line: number, column: number) => void
}

let latexConfigured = false

function configureLatex() {
  if (latexConfigured) return
  latexConfigured = true
  monaco.languages.registerCompletionItemProvider('latex', {
    triggerCharacters: ['\\', '{'],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position)
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      }
      const snippets = [
        ['section', '\\section{${1:标题}}', '章节'],
        ['subsection', '\\subsection{${1:标题}}', '二级章节'],
        ['begin', '\\begin{${1:environment}}\n\t${2}\n\\end{${1:environment}}', '环境'],
        ['figure', '\\begin{figure}[htbp]\n\t\\centering\n\t\\includegraphics[width=${1:0.8}\\textwidth]{${2:figures/image}}\n\t\\caption{${3:图注}}\n\t\\label{fig:${4:label}}\n\\end{figure}', '图片环境'],
        ['table', '\\begin{table}[htbp]\n\t\\centering\n\t\\caption{${1:表题}}\n\t\\begin{tabular}{${2:lcc}}\n\t\t\\toprule\n\t\t${3:内容} \\\\\n\t\t\\bottomrule\n\t\\end{tabular}\n\\end{table}', '表格环境'],
        ['cite', '\\cite{${1:key}}', '引用文献'],
        ['ref', '\\ref{${1:label}}', '交叉引用'],
        ['equation', '\\begin{equation}\n\t${1}\n\\end{equation}', '公式环境'],
        ['itemize', '\\begin{itemize}\n\t\\item ${1}\n\\end{itemize}', '无序列表'],
      ]
      return {
        suggestions: snippets.map(([label, insertText, detail]) => ({
          label: `\\${label}`,
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          detail,
          range,
        })),
      }
    },
  })

  monaco.editor.defineTheme('papertex-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'keyword.latex', foreground: '0D7C66' },
      { token: 'tag.latex', foreground: '0D7C66' },
      { token: 'comment', foreground: '829188', fontStyle: 'italic' },
      { token: 'string', foreground: '8B5D2E' },
    ],
    colors: {
      'editor.background': '#FBFCF9',
      'editor.foreground': '#26332E',
      'editorLineNumber.foreground': '#A4AEA8',
      'editorLineNumber.activeForeground': '#527267',
      'editor.lineHighlightBackground': '#F1F5F0',
      'editor.selectionBackground': '#CDE8DE',
      'editorCursor.foreground': '#087A63',
      'editorIndentGuide.background1': '#E5EAE6',
    },
  })
  monaco.editor.defineTheme('papertex-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword.latex', foreground: '65D6BA' },
      { token: 'tag.latex', foreground: '65D6BA' },
      { token: 'comment', foreground: '718078', fontStyle: 'italic' },
      { token: 'string', foreground: 'E4B579' },
    ],
    colors: {
      'editor.background': '#161C19',
      'editor.foreground': '#DDE5E0',
      'editorLineNumber.foreground': '#58645E',
      'editorLineNumber.activeForeground': '#A8B9B1',
      'editor.lineHighlightBackground': '#1D2622',
      'editor.selectionBackground': '#285347',
      'editorCursor.foreground': '#69DDBE',
      'editorIndentGuide.background1': '#2B3530',
    },
  })
}

configureLatex()

export function EditorPane({
  tabs,
  activePath,
  theme,
  diagnostics,
  rootDocument,
  jumpTarget,
  onActivate,
  onClose,
  onChange,
  onCursorChange,
}: EditorPaneProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const activeTab = tabs.find((tab) => tab.path === activePath) ?? null

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor
    configureLatex()
    editor.onDidChangeCursorPosition(({ position }) => onCursorChange(position.lineNumber, position.column))
  }

  useEffect(() => {
    const editor = editorRef.current
    const model = editor?.getModel()
    if (!model || !activeTab || activeTab.kind !== 'text') return
    const relevant = diagnostics.filter((item) => (item.file ?? rootDocument) === activeTab.path && item.line)
    monaco.editor.setModelMarkers(model, 'papertex-latex', relevant.map((item) => ({
      startLineNumber: item.line!,
      endLineNumber: item.line!,
      startColumn: 1,
      endColumn: Math.max(2, model.getLineMaxColumn(Math.min(item.line!, model.getLineCount()))),
      message: item.message,
      severity: item.severity === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
    })))
  }, [activeTab, diagnostics, rootDocument])

  useEffect(() => {
    if (!jumpTarget || jumpTarget.path !== activePath || !editorRef.current) return
    editorRef.current.revealLineInCenter(jumpTarget.line)
    editorRef.current.setPosition({ lineNumber: jumpTarget.line, column: 1 })
    editorRef.current.focus()
  }, [activePath, jumpTarget])

  return (
    <section className="editor-pane">
      <div className="editor-tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab.path === activePath}
            key={tab.path}
            className={`editor-tab ${tab.path === activePath ? 'editor-tab--active' : ''}`}
            onClick={() => onActivate(tab.path)}
            title={tab.path}
          >
            {tab.kind === 'image' ? <FileImage size={14} /> : tab.path.endsWith('.tex') ? <Braces size={14} /> : <FileText size={14} />}
            <span>{tab.name}</span>
            {tab.dirty && <i aria-label="未保存" />}
            <span
              className="editor-tab__close"
              role="button"
              tabIndex={0}
              onClick={(event) => { event.stopPropagation(); onClose(tab.path) }}
              onKeyDown={(event) => { if (event.key === 'Enter') onClose(tab.path) }}
            ><X size={13} /></span>
          </button>
        ))}
      </div>
      <div className="editor-surface">
        {!activeTab ? (
          <div className="editor-empty">
            <div className="editor-empty__glyph"><Braces size={34} /></div>
            <h3>打开一个文件开始写作</h3>
            <p>从左侧项目树选择 .tex、.bib 或其他文本文件。</p>
            <span><kbd>Ctrl</kbd><b>+</b><kbd>Enter</kbd> 编译论文</span>
          </div>
        ) : activeTab.kind === 'image' ? (
          <div className="asset-preview">
            <img src={activeTab.content} alt={activeTab.name} />
            <div><strong>{activeTab.name}</strong><span>{activeTab.mime}</span></div>
          </div>
        ) : activeTab.kind === 'unsupported' ? (
          <div className="editor-empty"><FileText size={32} /><h3>无法预览此文件</h3><p>{activeTab.name}</p></div>
        ) : (
          <Editor
            path={activeTab.path}
            language={languageForFile(activeTab.path)}
            value={activeTab.content}
            theme={theme === 'dark' ? 'papertex-dark' : 'papertex-light'}
            onMount={handleMount}
            onChange={(value) => onChange(activeTab.path, value ?? '')}
            options={{
              automaticLayout: true,
              fontFamily: "'JetBrains Mono', 'SFMono-Regular', Consolas, 'Liberation Mono', monospace",
              fontSize: 14,
              lineHeight: 23,
              fontLigatures: true,
              minimap: { enabled: false },
              wordWrap: 'on',
              wrappingIndent: 'indent',
              scrollBeyondLastLine: false,
              smoothScrolling: true,
              cursorSmoothCaretAnimation: 'on',
              padding: { top: 18, bottom: 24 },
              renderWhitespace: 'selection',
              bracketPairColorization: { enabled: true },
              guides: { bracketPairs: true, indentation: true },
              fixedOverflowWidgets: true,
              suggest: { showSnippets: true },
              tabSize: 2,
            }}
          />
        )}
      </div>
    </section>
  )
}
