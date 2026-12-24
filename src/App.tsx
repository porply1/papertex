import { LoaderCircle, Save, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CompilerDialog } from './components/CompilerDialog'
import { ConfirmDialog, InputDialog } from './components/Dialog'
import { EditorPane } from './components/EditorPane'
import { FileExplorer } from './components/FileExplorer'
import { PreviewPane } from './components/PreviewPane'
import { Toasts } from './components/Toast'
import { Topbar } from './components/Topbar'
import { Welcome } from './components/Welcome'
import { baseName, flattenFiles, parentPath } from './lib/files'
import { useEditorTabs } from './hooks/useEditorTabs'
import { useCompilation } from './hooks/useCompilation'
import { useWorkspaceLayout } from './hooks/useWorkspaceLayout'
import { errorMessage, useNotifications } from './hooks/useNotifications'
import type { Diagnostic, FileNode, InitialState, MenuAction, ProjectInfo, ProjectSnapshot } from './types'

type InputMode = 'file' | 'directory' | 'rename' | null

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
  const [platform, setPlatform] = useState<InitialState['platform']>('linux')
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [rootDocument, setRootDocument] = useState('')
  const [cursor, setCursor] = useState({ line: 1, column: 1 })
  const [inputMode, setInputMode] = useState<InputMode>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [jumpTarget, setJumpTarget] = useState<{ path: string; line: number; nonce: number } | null>(null)

  const { notify, toasts, dismiss } = useNotifications()
  const { theme, setTheme, leftWidth, rightWidth, startResize } = useWorkspaceLayout()
  const { tabs, activePath, setActivePath, resetTabs, loadPath, updateTabs,
    handleEditorChange, closeTab, refreshTabs, saveStatus, flushAll } = useEditorTabs(notify)
  const { compilers, setCompilers, engine, setEngine, compiling, result,
    compilerDialogOpen, setCompilerDialogOpen, checkingCompilers, redetectCompilers,
    previewView, setPreviewView, compile, stopCompile, savePdf, resetCompilation
  } = useCompilation(rootDocument, flushAll, notify)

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
      resetTabs()
      resetCompilation()
      setJumpTarget(null)
      setSelectedPath(null)
      setExpanded(new Set(snapshot.tree.filter((node) => node.kind === 'directory').map((node) => node.path)))
    }
    const root = chooseRootDocument(snapshot)
    setRootDocument(root)
    if (root) {
      localStorage.setItem(`papertex-root:${snapshot.project.path}`, root)
      if (resetWorkspace) await loadPath(root)
    }
  }, [chooseRootDocument, loadPath, resetTabs, resetCompilation])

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
      await refreshTabs()
    } catch (error) {
      notify(`刷新失败：${errorMessage(error)}`, 'error')
    }
  }, [notify, project, refreshTabs])

  useEffect(() => {
    // Some embedded editors consume F5 before the native menu accelerator.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F5' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      event.preventDefault()
      if (!event.repeat) void refreshProject()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [refreshProject])

  const handleFileOpen = useCallback((node: FileNode) => {
    if (node.kind === 'file') void loadPath(node.path)
  }, [loadPath])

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
        await flushAll()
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
  }, [flushAll, inputMode, loadPath, notify, selectedNode, updateTabs])

  const deleteSelected = useCallback(async () => {
    if (!selectedNode) return
    try {
      await flushAll()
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
  }, [activePath, flushAll, notify, rootDocument, selectedNode, updateTabs])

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

  const setRoot = useCallback((value: string) => {
    setRootDocument(value)
    if (project) localStorage.setItem(`papertex-root:${project.path}`, value)
  }, [project])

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
          theme={theme}
          modifier={platform === 'darwin' ? '⌘' : 'Ctrl'}
          onToggleTheme={() => setTheme((value) => value === 'dark' ? 'light' : 'dark')}
          onOpen={() => void openProject()}
          onCreate={(template) => void createProject(template)}
          onCompilerSettings={() => setCompilerDialogOpen(true)}
        />
        {compilerDialog}
        <Toasts items={toasts} onDismiss={dismiss} />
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
            nodes={tree}
            selectedPath={selectedPath ?? activePath}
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
            onActivate={(path) => { setActivePath(path); setSelectedPath(path) }}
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
            modifier={platform === 'darwin' ? '⌘' : 'Ctrl'}
            onDiagnostic={(diagnostic) => void handleDiagnostic(diagnostic)}
          />
        </div>
      </div>
      <footer className="statusbar">
        <span className={`save-state save-state--${saveStatus}`}>
          {saveStatus === 'saving' ? <LoaderCircle className="spin" size={12} /> : saveStatus === 'error' ? <WifiOff size={12} /> : <Save size={12} />}
          {saveStatus === 'saving' ? '正在保存' : saveStatus === 'error' ? '保存失败' : '已保存'}
        </span>
        <span className="statusbar__path">{activePath ?? '未打开文件'}</span>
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
      <Toasts items={toasts} onDismiss={dismiss} />
    </div>
  )
}
