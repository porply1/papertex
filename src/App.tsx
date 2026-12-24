import { LoaderCircle, Save, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { CompilerDialog } from './components/CompilerDialog'
import { ConfirmDialog, InputDialog } from './components/Dialog'
import { EditorPane } from './components/EditorPane'
import { FileExplorer } from './components/FileExplorer'
import { PreviewPane } from './components/PreviewPane'
import { Toasts, type ToastState } from './components/Toast'
import { Topbar } from './components/Topbar'
import { Welcome } from './components/Welcome'
import { baseName, flattenFiles, isImageFile, isTextFile, parentPath } from './lib/files'
import type {
  CompileEngine,
  CompileResult,
  CompilerInfo,
  Diagnostic,
  EditorTab,
  FileNode,
  InitialState,
  MenuAction,
  ProjectInfo,
  ProjectSnapshot,
} from './types'

type Theme = 'light' | 'dark'
type InputMode = 'file' | 'directory' | 'rename' | null

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function findNode(nodes: FileNode[], target: string | null): FileNode | null {
  if (!target) return null
  for (const node of nodes) {
    if (node.path === target) return node
    if (node.children) {
      const found = findNode(node.children, target)
      if (found) return found
    }
  }
  return null
}

function remapPath(value: string, oldPath: string, newPath: string): string {
  if (value === oldPath) return newPath
  return value.startsWith(`${oldPath}/`) ? `${newPath}${value.slice(oldPath.length)}` : value
}

export default function App() {
  const [initializing, setInitializing] = useState(true)
  const [project, setProject] = useState<ProjectInfo | null>(null)
  const [tree, setTree] = useState<FileNode[]>([])
  const [compilers, setCompilers] = useState<CompilerInfo[]>([])
  const [platform, setPlatform] = useState<InitialState['platform']>('linux')
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('papertex-theme') === 'dark' ? 'dark' : 'light'))
  const [tabs, setTabs] = useState<EditorTab[]>([])
  const tabsRef = useRef<EditorTab[]>([])
  const [activePath, setActivePath] = useState<string | null>(null)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [rootDocument, setRootDocument] = useState('')
  const [engine, setEngine] = useState<CompileEngine>('auto')
  const [result, setResult] = useState<CompileResult | null>(null)
  const [compiling, setCompiling] = useState(false)
  const [previewView, setPreviewView] = useState<'pdf' | 'logs'>('pdf')
  const [cursor, setCursor] = useState({ line: 1, column: 1 })
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved')
  const [inputMode, setInputMode] = useState<InputMode>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [compilerDialogOpen, setCompilerDialogOpen] = useState(false)
  const [checkingCompilers, setCheckingCompilers] = useState(false)
  const [jumpTarget, setJumpTarget] = useState<{ path: string; line: number; nonce: number } | null>(null)
  const [toasts, setToasts] = useState<ToastState[]>([])
  const [leftWidth, setLeftWidth] = useState(() => Number(localStorage.getItem('papertex-left-width')) || 244)
  const [rightWidth, setRightWidth] = useState(() => Number(localStorage.getItem('papertex-right-width')) || 520)
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const pendingWrites = useRef(new Map<string, Promise<void>>())
  const toastCounter = useRef(0)

  const updateTabs = useCallback((updater: (current: EditorTab[]) => EditorTab[]) => {
    setTabs((current) => {
      const next = updater(current)
      tabsRef.current = next
      return next
    })
  }, [])

  const notify = useCallback((message: string, type: ToastState['type'] = 'info') => {
    const id = ++toastCounter.current
    setToasts((items) => [...items, { id, type, message }].slice(-4))
    setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 4_500)
  }, [])

  const persistContent = useCallback(async (filePath: string, content: string) => {
    const previous = pendingWrites.current.get(filePath) ?? Promise.resolve()
    setSaveStatus('saving')
    const operation = previous
      .catch(() => undefined)
      .then(() => window.papertex.writeTextFile(filePath, content))
      .then(() => {
        updateTabs((items) => items.map((item) => item.path === filePath && item.content === content ? { ...item, dirty: false } : item))
        setSaveStatus('saved')
      })
      .catch((error: unknown) => {
        setSaveStatus('error')
        notify(`保存失败：${errorMessage(error)}`, 'error')
        throw error
      })
      .finally(() => {
        if (pendingWrites.current.get(filePath) === operation) pendingWrites.current.delete(filePath)
      })
    pendingWrites.current.set(filePath, operation)
    return operation
  }, [notify, updateTabs])

  const scheduleSave = useCallback((filePath: string, content: string) => {
    const oldTimer = saveTimers.current.get(filePath)
    if (oldTimer) clearTimeout(oldTimer)
    saveTimers.current.set(filePath, setTimeout(() => {
      saveTimers.current.delete(filePath)
      void persistContent(filePath, content)
    }, 650))
  }, [persistContent])

  const flushAll = useCallback(async () => {
    for (const timer of saveTimers.current.values()) clearTimeout(timer)
    saveTimers.current.clear()
    await Promise.allSettled([...pendingWrites.current.values()])
    const dirty = tabsRef.current.filter((tab) => tab.kind === 'text' && tab.dirty)
    const outcomes = await Promise.allSettled(dirty.map((tab) => persistContent(tab.path, tab.content)))
    if (outcomes.some((outcome) => outcome.status === 'rejected')) throw new Error('有文件未能保存')
  }, [persistContent])

  const loadPath = useCallback(async (filePath: string) => {
    const existing = tabsRef.current.find((tab) => tab.path === filePath)
    if (existing) {
      setActivePath(filePath)
      return
    }
    try {
      let tab: EditorTab
      if (isTextFile(filePath)) {
        tab = { path: filePath, name: baseName(filePath), kind: 'text', content: await window.papertex.readTextFile(filePath), dirty: false }
      } else if (isImageFile(filePath)) {
        const asset = await window.papertex.readAsset(filePath)
        tab = { path: filePath, name: baseName(filePath), kind: 'image', content: asset.dataUrl, mime: asset.mime, dirty: false }
      } else {
        tab = { path: filePath, name: baseName(filePath), kind: 'unsupported', content: '', dirty: false }
      }
      updateTabs((items) => [...items, tab])
      setActivePath(filePath)
    } catch (error) {
      notify(`无法打开文件：${errorMessage(error)}`, 'error')
    }
  }, [notify, updateTabs])

  const chooseRootDocument = useCallback((snapshot: ProjectSnapshot): string => {
    const files = flattenFiles(snapshot.tree).filter((file) => file.path.toLowerCase().endsWith('.tex'))
    const saved = localStorage.getItem(`papertex-root:${snapshot.project.path}`)
    return files.find((file) => file.path === saved)?.path
      ?? files.find((file) => file.path.toLowerCase() === 'main.tex')?.path
      ?? files[0]?.path
      ?? ''
  }, [])

  const applyProject = useCallback(async (snapshot: ProjectSnapshot, resetWorkspace: boolean) => {
    setProject(snapshot.project)
    setTree(snapshot.tree)
    if (resetWorkspace) {
      for (const timer of saveTimers.current.values()) clearTimeout(timer)
      saveTimers.current.clear()
      tabsRef.current = []
      setTabs([])
      setActivePath(null)
      setSelectedPath(null)
      setExpanded(new Set(snapshot.tree.filter((node) => node.kind === 'directory').map((node) => node.path)))
      setResult(null)
      setPreviewView('pdf')
    }
    const root = chooseRootDocument(snapshot)
    setRootDocument(root)
    if (root) {
      localStorage.setItem(`papertex-root:${snapshot.project.path}`, root)
      if (resetWorkspace) await loadPath(root)
    }
  }, [chooseRootDocument, loadPath])

  const openProject = useCallback(async () => {
    try {
      await flushAll()
      const snapshot = await window.papertex.openProject()
      if (snapshot) await applyProject(snapshot, true)
    } catch (error) {
      notify(`打开项目失败：${errorMessage(error)}`, 'error')
    }
  }, [applyProject, flushAll, notify])

  const createProject = useCallback(async (template: 'chinese' | 'english') => {
    try {
      await flushAll()
      const snapshot = await window.papertex.createProject(template)
      if (snapshot) {
        await applyProject(snapshot, true)
        notify('论文项目已创建', 'success')
      }
    } catch (error) {
      notify(`创建项目失败：${errorMessage(error)}`, 'error')
    }
  }, [applyProject, flushAll, notify])

  useEffect(() => {
    let disposed = false
    window.papertex.getInitialState()
      .then(async (state) => {
        if (disposed) return
        setCompilers(state.compilers)
        setPlatform(state.platform)
        if (state.project) await applyProject({ project: state.project, tree: state.tree }, true)
      })
      .catch((error: unknown) => notify(`应用初始化失败：${errorMessage(error)}`, 'error'))
      .finally(() => !disposed && setInitializing(false))
    return () => { disposed = true }
  }, [applyProject, notify])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('papertex-theme', theme)
  }, [theme])

  const texFiles = useMemo(() => flattenFiles(tree).filter((file) => file.path.toLowerCase().endsWith('.tex')), [tree])
  const selectedNode = useMemo(() => findNode(tree, selectedPath), [selectedPath, tree])

  useEffect(() => {
    if (!project) return
    if (rootDocument && texFiles.some((file) => file.path === rootDocument)) return
    const next = texFiles.find((file) => file.path === 'main.tex')?.path ?? texFiles[0]?.path ?? ''
    setRootDocument(next)
  }, [project, rootDocument, texFiles])

  const refreshProject = useCallback(async () => {
    if (!project) return
    try {
      const snapshot = await window.papertex.refreshProject()
      setTree(snapshot.tree)
    } catch (error) {
      notify(`刷新失败：${errorMessage(error)}`, 'error')
    }
  }, [notify, project])

  const handleFileOpen = useCallback((node: FileNode) => {
    if (node.kind === 'file') void loadPath(node.path)
  }, [loadPath])

  const handleEditorChange = useCallback((filePath: string, content: string) => {
    updateTabs((items) => items.map((item) => item.path === filePath ? { ...item, content, dirty: true } : item))
    scheduleSave(filePath, content)
  }, [scheduleSave, updateTabs])

  const closeTab = useCallback(async (filePath: string) => {
    const tab = tabsRef.current.find((item) => item.path === filePath)
    const timer = saveTimers.current.get(filePath)
    if (timer) { clearTimeout(timer); saveTimers.current.delete(filePath) }
    if (tab?.dirty && tab.kind === 'text') {
      try { await persistContent(tab.path, tab.content) } catch { return }
    }
    updateTabs((items) => {
      const index = items.findIndex((item) => item.path === filePath)
      const next = items.filter((item) => item.path !== filePath)
      if (activePath === filePath) setActivePath(next[Math.max(0, index - 1)]?.path ?? null)
      return next
    })
  }, [activePath, persistContent, updateTabs])

  const compile = useCallback(async () => {
    if (!rootDocument || compiling) return
    try {
      await flushAll()
      setCompiling(true)
      const next = await window.papertex.compile({ path: rootDocument, engine })
      setResult(next)
      setPreviewView(next.success ? 'pdf' : 'logs')
      notify(next.message ?? (next.success ? '编译成功' : '编译失败'), next.success ? 'success' : 'error')
      if (!next.success && !compilers.some((item) => item.available)) setCompilerDialogOpen(true)
    } catch (error) {
      notify(`编译失败：${errorMessage(error)}`, 'error')
      setPreviewView('logs')
    } finally {
      setCompiling(false)
    }
  }, [compilers, compiling, engine, flushAll, notify, rootDocument])

  const stopCompile = useCallback(async () => {
    await window.papertex.stopCompile()
  }, [])

  const savePdf = useCallback(async () => {
    try {
      const saved = await window.papertex.savePdf()
      if (saved) notify('PDF 已导出', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }, [notify])

  const exportZip = useCallback(async () => {
    try {
      await flushAll()
      const saved = await window.papertex.exportProjectZip()
      if (saved) notify('项目压缩包已导出', 'success')
    } catch (error) {
      notify(`导出失败：${errorMessage(error)}`, 'error')
    }
  }, [flushAll, notify])

  const handleInputConfirm = useCallback(async (value: string) => {
    if (!inputMode) return
    try {
      if (inputMode === 'rename' && selectedNode) {
        const oldPath = selectedNode.path
        const nextPath = [parentPath(oldPath), value].filter(Boolean).join('/')
        const snapshot = await window.papertex.renameEntry(oldPath, value)
        setTree(snapshot.tree)
        updateTabs((items) => items.map((item) => {
          const mapped = remapPath(item.path, oldPath, nextPath)
          return mapped === item.path ? item : { ...item, path: mapped, name: baseName(mapped) }
        }))
        setActivePath((current) => current ? remapPath(current, oldPath, nextPath) : current)
        setSelectedPath(nextPath)
        setRootDocument((current) => remapPath(current, oldPath, nextPath))
      } else {
        const targetParent = selectedNode?.kind === 'directory' ? selectedNode.path : selectedNode ? parentPath(selectedNode.path) : ''
        const kind = inputMode === 'directory' ? 'directory' : 'file'
        const snapshot = await window.papertex.createEntry(targetParent, value, kind)
        setTree(snapshot.tree)
        if (targetParent) setExpanded((current) => new Set(current).add(targetParent))
        const createdPath = [targetParent, value].filter(Boolean).join('/')
        setSelectedPath(createdPath)
        if (kind === 'file') await loadPath(createdPath)
      }
      setInputMode(null)
    } catch (error) {
      notify(`操作失败：${errorMessage(error)}`, 'error')
    }
  }, [inputMode, loadPath, notify, selectedNode, updateTabs])

  const deleteSelected = useCallback(async () => {
    if (!selectedNode) return
    try {
      const deletedPath = selectedNode.path
      const snapshot = await window.papertex.deleteEntry(deletedPath)
      setTree(snapshot.tree)
      updateTabs((items) => items.filter((item) => item.path !== deletedPath && !item.path.startsWith(`${deletedPath}/`)))
      if (activePath === deletedPath || activePath?.startsWith(`${deletedPath}/`)) setActivePath(null)
      if (rootDocument === deletedPath || rootDocument.startsWith(`${deletedPath}/`)) setRootDocument('')
      setSelectedPath(null)
      setDeleteOpen(false)
      notify('已移到系统回收站', 'success')
    } catch (error) {
      notify(`删除失败：${errorMessage(error)}`, 'error')
    }
  }, [activePath, notify, rootDocument, selectedNode, updateTabs])

  const importFiles = useCallback(async () => {
    const target = selectedNode?.kind === 'directory' ? selectedNode.path : selectedNode ? parentPath(selectedNode.path) : ''
    try {
      const snapshot = await window.papertex.importFiles(target)
      if (snapshot) {
        setTree(snapshot.tree)
        if (target) setExpanded((current) => new Set(current).add(target))
      }
    } catch (error) {
      notify(`导入失败：${errorMessage(error)}`, 'error')
    }
  }, [notify, selectedNode])

  const handleDiagnostic = useCallback(async (diagnostic: Diagnostic) => {
    const targetPath = diagnostic.file ?? rootDocument
    if (!targetPath || !diagnostic.line) return
    await loadPath(targetPath)
    setJumpTarget({ path: targetPath, line: diagnostic.line, nonce: Date.now() })
  }, [loadPath, rootDocument])

  const redetectCompilers = useCallback(async () => {
    setCheckingCompilers(true)
    try {
      const next = await window.papertex.detectCompilers()
      setCompilers(next)
      notify(next.some((item) => item.available) ? '编译器检测完成' : '仍未检测到编译器', next.some((item) => item.available) ? 'success' : 'info')
    } catch (error) {
      notify(`检测失败：${errorMessage(error)}`, 'error')
    } finally {
      setCheckingCompilers(false)
    }
  }, [notify])

  const setRoot = useCallback((value: string) => {
    setRootDocument(value)
    if (project) localStorage.setItem(`papertex-root:${project.path}`, value)
  }, [project])

  const startResize = useCallback((side: 'left' | 'right', event: ReactPointerEvent) => {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = side === 'left' ? leftWidth : rightWidth
    let finalWidth = startWidth
    document.body.classList.add('is-resizing')
    const move = (pointerEvent: PointerEvent) => {
      const delta = pointerEvent.clientX - startX
      const next = side === 'left'
        ? Math.min(390, Math.max(190, startWidth + delta))
        : Math.min(820, Math.max(330, startWidth - delta))
      finalWidth = next
      if (side === 'left') setLeftWidth(next)
      else setRightWidth(next)
    }
    const up = () => {
      document.body.classList.remove('is-resizing')
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', up)
      localStorage.setItem(side === 'left' ? 'papertex-left-width' : 'papertex-right-width', String(finalWidth))
    }
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerup', up)
  }, [leftWidth, rightWidth])

  const actionHandlers = useRef<Record<MenuAction, () => void>>({
    'new-project': () => undefined,
    'open-project': () => undefined,
    save: () => undefined,
    compile: () => undefined,
    'save-pdf': () => undefined,
    refresh: () => undefined,
    'toggle-theme': () => undefined,
  })
  actionHandlers.current = {
    'new-project': () => void createProject('chinese'),
    'open-project': () => void openProject(),
    save: () => void flushAll().then(() => notify('所有文件已保存', 'success')).catch(() => undefined),
    compile: () => void compile(),
    'save-pdf': () => void savePdf(),
    refresh: () => void refreshProject(),
    'toggle-theme': () => setTheme((value) => value === 'dark' ? 'light' : 'dark'),
  }

  useEffect(() => window.papertex.onMenuAction((action) => actionHandlers.current[action]()), [])

  if (initializing) {
    return <div className="app-loading"><LoaderCircle className="spin" size={30} /><strong>PaperTeX</strong><span>正在打开桌面工作区…</span></div>
  }

  const compilerDialog = (
    <CompilerDialog
      open={compilerDialogOpen}
      platform={platform}
      compilers={compilers}
      checking={checkingCompilers}
      onClose={() => setCompilerDialogOpen(false)}
      onRefresh={() => void redetectCompilers()}
    />
  )

  if (!project) {
    return (
      <div className="app-shell">
        <Welcome
          compilers={compilers}
          loading={false}
          onOpen={() => void openProject()}
          onCreate={(template) => void createProject(template)}
          onCompilerSettings={() => setCompilerDialogOpen(true)}
        />
        {compilerDialog}
        <Toasts items={toasts} onDismiss={(id) => setToasts((items) => items.filter((item) => item.id !== id))} />
      </div>
    )
  }

  return (
    <div className="app-shell workspace-shell">
      <Topbar
        project={project}
        texFiles={texFiles}
        rootDocument={rootDocument}
        engine={engine}
        compilers={compilers}
        theme={theme}
        compiling={compiling}
        result={result}
        onOpen={() => void openProject()}
        onRootChange={setRoot}
        onEngineChange={setEngine}
        onCompile={() => void compile()}
        onStop={() => void stopCompile()}
        onSavePdf={() => void savePdf()}
        onExportZip={() => void exportZip()}
        onToggleTheme={() => setTheme((value) => value === 'dark' ? 'light' : 'dark')}
        onCompilerSettings={() => setCompilerDialogOpen(true)}
      />
      <div className="workspace">
        <div className="workspace__left" style={{ width: leftWidth }}>
          <FileExplorer
            project={project}
            nodes={tree}
            selectedPath={selectedPath}
            selectedNode={selectedNode}
            expanded={expanded}
            onSelect={(node) => setSelectedPath(node.path)}
            onOpen={handleFileOpen}
            onToggle={(filePath) => setExpanded((current) => {
              const next = new Set(current)
              if (next.has(filePath)) next.delete(filePath); else next.add(filePath)
              return next
            })}
            onCreateFile={() => setInputMode('file')}
            onCreateFolder={() => setInputMode('directory')}
            onImport={() => void importFiles()}
            onRename={() => selectedNode && setInputMode('rename')}
            onDelete={() => selectedNode && setDeleteOpen(true)}
            onRefresh={() => void refreshProject()}
            onExport={() => void exportZip()}
            onRevealProject={() => void window.papertex.revealProject()}
          />
        </div>
        <div className="split-handle" onPointerDown={(event) => startResize('left', event)} />
        <div className="workspace__center">
          <EditorPane
            tabs={tabs}
            activePath={activePath}
            theme={theme}
            diagnostics={result?.diagnostics ?? []}
            rootDocument={rootDocument}
            jumpTarget={jumpTarget}
            onActivate={setActivePath}
            onClose={(filePath) => void closeTab(filePath)}
            onChange={handleEditorChange}
            onCursorChange={(line, column) => setCursor({ line, column })}
          />
        </div>
        <div className="split-handle" onPointerDown={(event) => startResize('right', event)} />
        <div className="workspace__right" style={{ width: rightWidth }}>
          <PreviewPane
            result={result}
            compiling={compiling}
            view={previewView}
            onViewChange={setPreviewView}
            onCompile={() => void compile()}
            onStop={() => void stopCompile()}
            onSavePdf={() => void savePdf()}
            onDiagnostic={(diagnostic) => void handleDiagnostic(diagnostic)}
          />
        </div>
      </div>
      <footer className="statusbar">
        <span className={`save-state save-state--${saveStatus}`}>
          {saveStatus === 'saving' ? <LoaderCircle className="spin" size={12} /> : saveStatus === 'error' ? <WifiOff size={12} /> : <Save size={12} />}
          {saveStatus === 'saving' ? '正在保存' : saveStatus === 'error' ? '保存失败' : '已自动保存'}
        </span>
        <span>{activePath ?? '未打开文件'}</span>
        <i />
        <span>UTF-8</span>
        <span>行 {cursor.line}，列 {cursor.column}</span>
        <span>LaTeX</span>
      </footer>

      <InputDialog
        open={inputMode !== null}
        title={inputMode === 'rename' ? '重命名' : inputMode === 'directory' ? '新建文件夹' : '新建文件'}
        description={inputMode === 'rename' ? `修改“${selectedNode?.name ?? ''}”的名称。` : selectedNode ? `将在 ${selectedNode.kind === 'directory' ? selectedNode.path : parentPath(selectedNode.path) || '项目根目录'} 中创建。` : '将在项目根目录中创建。'}
        label={inputMode === 'directory' ? '文件夹名称' : '文件名称'}
        initialValue={inputMode === 'rename' ? selectedNode?.name : inputMode === 'file' ? 'section.tex' : 'chapters'}
        confirmLabel={inputMode === 'rename' ? '重命名' : '创建'}
        onCancel={() => setInputMode(null)}
        onConfirm={(value) => void handleInputConfirm(value)}
      />
      <ConfirmDialog
        open={deleteOpen}
        title={`移到回收站？`}
        description={`“${selectedNode?.name ?? ''}”${selectedNode?.kind === 'directory' ? '及其全部内容' : ''}将被移到系统回收站，可以从那里恢复。`}
        confirmLabel="移到回收站"
        danger
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void deleteSelected()}
      />
      {compilerDialog}
      <Toasts items={toasts} onDismiss={(id) => setToasts((items) => items.filter((item) => item.id !== id))} />
    </div>
  )
}
