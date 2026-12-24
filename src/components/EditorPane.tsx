import Editor, { type OnMount } from '@monaco-editor/react'
import { Braces, FileImage, FileText, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { languageForFile } from '../lib/files'
import { latexCompletions } from '../lib/latexCompletions'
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
      const line = model.getLineContent(position.lineNumber)
      return {
        suggestions: latexCompletions(line, position.column).map(({ startColumn, endColumn, ...snippet }) => ({
          ...snippet,
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range: new monaco.Range(position.lineNumber, startColumn, position.lineNumber, endColumn),
        })),
      }
    },
  })

  monaco.editor.defineTheme('papertex-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '244F99' },
      { token: 'type.identifier', foreground: '863862', fontStyle: 'bold' },
      { token: 'number', foreground: '945326' },
      { token: 'tag.latex', foreground: '234E9B' },
      { token: 'comment', foreground: '727D8B', fontStyle: 'italic' },
      { token: 'string', foreground: '935228' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#242A34',
      'editorLineNumber.foreground': '#9DA4AF',
      'editorLineNumber.activeForeground': '#53617B',
      'editor.lineHighlightBackground': '#F5F7FA',
      'editor.selectionBackground': '#D7E5FC',
      'editorCursor.foreground': '#234E9B',
      'editorIndentGuide.background1': '#E8EBF0',
    },
  })
  monaco.editor.defineTheme('papertex-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '93BAFF' },
      { token: 'type.identifier', foreground: 'F0A5CF', fontStyle: 'bold' },
      { token: 'number', foreground: 'EDC690' },
      { token: 'tag.latex', foreground: '93BAFF' },
      { token: 'comment', foreground: '8C96A8', fontStyle: 'italic' },
      { token: 'string', foreground: 'EDC690' },
    ],
    colors: {
      'editor.background': '#202228',
      'editor.foreground': '#E2E5EB',
      'editorLineNumber.foreground': '#717988',
      'editorLineNumber.activeForeground': '#B8C3D2',
      'editor.lineHighlightBackground': '#282B33',
      'editor.selectionBackground': '#374A6A',
      'editorCursor.foreground': '#97BFFF',
      'editorIndentGuide.background1': '#343842',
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
            <p>从左侧打开文件</p>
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
              tabCompletion: 'on',
              quickSuggestions: false,
              wordBasedSuggestions: 'off',
              acceptSuggestionOnEnter: 'off',
              suggestSelection: 'first',
              lineNumbersMinChars: 3,
              scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
              overviewRulerLanes: 0,
              hideCursorInOverviewRuler: true,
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
