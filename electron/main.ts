import { createWriteStream } from 'node:fs'
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  stat,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { compileLatex, detectCompilers, stopCompilation } from './lib/compiler'
import { resolveProjectPath, validateEntryName } from './lib/path-safety'
import { chineseMainTex, englishMainTex, referencesBib } from './templates'
import type {
  AssetResult,
  CompileRequest,
  CompilerInfo,
  FileNode,
  InitialState,
  MenuAction,
  ProjectInfo,
  ProjectSnapshot,
} from './types'

app.setName('PaperTeX')

const MAX_TEXT_FILE_SIZE = 10 * 1024 * 1024
const MAX_ASSET_SIZE = 30 * 1024 * 1024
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

let mainWindow: BrowserWindow | null = null
let projectRoot: string | null = null
let compilerCache: { value: CompilerInfo[]; timestamp: number } | null = null
let lastPdf: { data: Buffer; suggestedName: string } | null = null

interface Settings {
  recentProject?: string
}

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

async function readSettings(): Promise<Settings> {
  try {
    return JSON.parse(await readFile(settingsPath(), 'utf8')) as Settings
  } catch {
    return {}
  }
}

async function writeSettings(settings: Settings): Promise<void> {
  await mkdir(path.dirname(settingsPath()), { recursive: true })
  await writeFile(settingsPath(), JSON.stringify(settings, null, 2), 'utf8')
}

function ensureString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') throw new Error(`${fieldName} 必须是字符串`)
  return value
}

function requireProject(): string {
  if (!projectRoot) throw new Error('请先打开一个论文项目')
  return projectRoot
}

function toRelative(root: string, absolute: string): string {
  return path.relative(root, absolute).split(path.sep).join('/')
}

function shouldIgnore(name: string): boolean {
  if (IGNORED_NAMES.has(name)) return true
  return IGNORED_SUFFIXES.some((suffix) => name.endsWith(suffix))
}

async function readTree(root: string, directory = root, depth = 0): Promise<FileNode[]> {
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

function projectInfo(root: string): ProjectInfo {
  return { name: path.basename(root), path: root }
}

async function snapshot(root = requireProject()): Promise<ProjectSnapshot> {
  return { project: projectInfo(root), tree: await readTree(root) }
}

async function setProject(root: string): Promise<ProjectSnapshot> {
  const rootStat = await stat(root)
  if (!rootStat.isDirectory()) throw new Error('选择的路径不是文件夹')
  projectRoot = await realpath(root)
  lastPdf = null
  await writeSettings({ recentProject: projectRoot })
  const result = await snapshot(projectRoot)
  mainWindow?.setTitle(`${result.project.name} — PaperTeX`)
  return result
}

async function getCompilers(force = false): Promise<CompilerInfo[]> {
  const now = Date.now()
  if (!force && compilerCache && now - compilerCache.timestamp < 30_000) {
    return compilerCache.value
  }
  const value = await detectCompilers()
  compilerCache = { value, timestamp: now }
  return value
}

function mimeType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase()
  const types: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.bmp': 'image/bmp',
    '.pdf': 'application/pdf',
  }
  return types[extension] ?? 'application/octet-stream'
}

async function uniqueDestination(directory: string, sourceName: string): Promise<string> {
  const parsed = path.parse(sourceName)
  let candidate = path.join(directory, sourceName)
  let counter = 1
  while (true) {
    try {
      await stat(candidate)
      candidate = path.join(directory, `${parsed.name}-${counter}${parsed.ext}`)
      counter += 1
    } catch {
      return candidate
    }
  }
}

async function exportProjectZip(root: string): Promise<string | null> {
  const choice = await dialog.showSaveDialog(mainWindow!, {
    title: '导出论文项目',
    defaultPath: `${path.basename(root)}.zip`,
    filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
  })
  if (choice.canceled || !choice.filePath) return null

  const { ZipArchive } = await import('archiver')
  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(choice.filePath!)
    const archive = new ZipArchive({ zlib: { level: 9 } })
    output.on('close', () => resolve())
    output.on('error', reject)
    archive.on('error', reject)
    archive.pipe(output)
    archive.glob('**/*', {
      cwd: root,
      dot: true,
      ignore: ['.git/**', 'node_modules/**', 'dist/**', 'release/**'],
    })
    void archive.finalize()
  })
  return choice.filePath
}

function sendMenuAction(action: MenuAction): void {
  mainWindow?.webContents.send('menu:action', action)
}

function createApplicationMenu(): void {
  const isMac = process.platform === 'darwin'
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    {
      label: '文件',
      submenu: [
        { label: '新建论文项目…', accelerator: 'CmdOrCtrl+Shift+N', click: () => sendMenuAction('new-project') },
        { label: '打开论文项目…', accelerator: 'CmdOrCtrl+O', click: () => sendMenuAction('open-project') },
        { type: 'separator' },
        { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => sendMenuAction('save') },
        { label: '导出 PDF…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenuAction('save-pdf') },
        { type: 'separator' },
        ...(isMac ? [] : [{ role: 'quit' as const, label: '退出' }]),
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '编译',
      submenu: [
        { label: '编译论文', accelerator: 'CmdOrCtrl+Enter', click: () => sendMenuAction('compile') },
        { label: '停止编译', accelerator: 'CmdOrCtrl+.', click: () => stopCompilation() },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '刷新项目文件', accelerator: 'F5', click: () => sendMenuAction('refresh') },
        { label: '切换深浅主题', accelerator: 'CmdOrCtrl+Shift+L', click: () => sendMenuAction('toggle-theme') },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function registerIpc(): void {
  ipcMain.handle('app:initial-state', async (): Promise<InitialState> => {
    let project: ProjectInfo | null = null
    let tree: FileNode[] = []
    if (projectRoot) {
      try {
        const current = await snapshot(projectRoot)
        project = current.project
        tree = current.tree
      } catch {
        projectRoot = null
      }
    }
    return {
      project,
      tree,
      compilers: await getCompilers(),
      platform: process.platform,
      appVersion: app.getVersion(),
    }
  })

  ipcMain.handle('project:open', async (): Promise<ProjectSnapshot | null> => {
    const choice = await dialog.showOpenDialog(mainWindow!, {
      title: '打开论文项目',
      properties: ['openDirectory', 'createDirectory'],
    })
    if (choice.canceled || choice.filePaths.length === 0) return null
    return setProject(choice.filePaths[0])
  })

  ipcMain.handle(
    'project:create',
    async (_event, template: 'chinese' | 'english' = 'chinese'): Promise<ProjectSnapshot | null> => {
      const choice = await dialog.showSaveDialog(mainWindow!, {
        title: '新建论文项目',
        defaultPath: path.join(app.getPath('documents'), template === 'chinese' ? '我的论文' : 'My Paper'),
        buttonLabel: '创建项目',
        nameFieldLabel: '项目名称',
        properties: ['createDirectory', 'showOverwriteConfirmation'],
      })
      if (choice.canceled || !choice.filePath) return null

      const target = choice.filePath
      let nonEmpty = false
      try {
        nonEmpty = (await readdir(target)).length > 0
      } catch {
        nonEmpty = false
      }
      if (nonEmpty) {
        const confirm = await dialog.showMessageBox(mainWindow!, {
          type: 'warning',
          title: '文件夹不为空',
          message: '所选文件夹中已有内容。是否在其中创建论文文件？',
          detail: '现有文件会保留，但同名的 main.tex 和 references.bib 将被覆盖。',
          buttons: ['取消', '继续创建'],
          defaultId: 0,
          cancelId: 0,
        })
        if (confirm.response !== 1) return null
      }

      await mkdir(path.join(target, 'figures'), { recursive: true })
      await writeFile(path.join(target, 'main.tex'), template === 'chinese' ? chineseMainTex : englishMainTex, 'utf8')
      await writeFile(path.join(target, 'references.bib'), referencesBib, 'utf8')
      return setProject(target)
    },
  )

  ipcMain.handle('project:refresh', async (): Promise<ProjectSnapshot> => snapshot())
  ipcMain.handle('project:export-zip', async (): Promise<string | null> => exportProjectZip(requireProject()))
  ipcMain.handle('project:reveal', async (): Promise<void> => shell.showItemInFolder(requireProject()))

  ipcMain.handle('file:read-text', async (_event, relativePath: unknown): Promise<string> => {
    const target = await resolveProjectPath(requireProject(), ensureString(relativePath, '文件路径'), { mustExist: true })
    const fileStat = await stat(target)
    if (!fileStat.isFile()) throw new Error('目标不是文件')
    if (fileStat.size > MAX_TEXT_FILE_SIZE) throw new Error('文本文件超过 10 MB，无法在编辑器中打开')
    return readFile(target, 'utf8')
  })

  ipcMain.handle(
    'file:write-text',
    async (_event, relativePath: unknown, content: unknown): Promise<void> => {
      const target = await resolveProjectPath(requireProject(), ensureString(relativePath, '文件路径'), { mustExist: true })
      const text = ensureString(content, '文件内容')
      if (Buffer.byteLength(text, 'utf8') > MAX_TEXT_FILE_SIZE) throw new Error('文本文件超过 10 MB，拒绝保存')
      await writeFile(target, text, 'utf8')
    },
  )

  ipcMain.handle('file:read-asset', async (_event, relativePath: unknown): Promise<AssetResult> => {
    const target = await resolveProjectPath(requireProject(), ensureString(relativePath, '文件路径'), { mustExist: true })
    const fileStat = await stat(target)
    if (!fileStat.isFile()) throw new Error('目标不是文件')
    if (fileStat.size > MAX_ASSET_SIZE) throw new Error('预览文件超过 30 MB')
    const mime = mimeType(target)
    const data = await readFile(target)
    return { mime, dataUrl: `data:${mime};base64,${data.toString('base64')}` }
  })

  ipcMain.handle(
    'file:create',
    async (_event, parentPath: unknown, name: unknown, kind: unknown): Promise<ProjectSnapshot> => {
      const root = requireProject()
      const parentValue = ensureString(parentPath, '父目录')
      const parent = parentValue
        ? await resolveProjectPath(root, parentValue, { mustExist: true })
        : root
      const cleanName = validateEntryName(ensureString(name, '名称'))
      const target = path.join(parent, cleanName)
      await resolveProjectPath(root, toRelative(root, target))
      if (kind === 'directory') await mkdir(target)
      else if (kind === 'file') await writeFile(target, '', { encoding: 'utf8', flag: 'wx' })
      else throw new Error('未知的文件类型')
      return snapshot()
    },
  )

  ipcMain.handle(
    'file:rename',
    async (_event, relativePath: unknown, newName: unknown): Promise<ProjectSnapshot> => {
      const root = requireProject()
      const source = await resolveProjectPath(root, ensureString(relativePath, '文件路径'), { mustExist: true })
      const target = path.join(path.dirname(source), validateEntryName(ensureString(newName, '新名称')))
      await resolveProjectPath(root, toRelative(root, target))
      if (source !== target) {
        try {
          await stat(target)
          throw new Error('同名文件或文件夹已经存在')
        } catch (error) {
          if (error instanceof Error && error.message === '同名文件或文件夹已经存在') throw error
        }
      }
      await rename(source, target)
      return snapshot()
    },
  )

  ipcMain.handle('file:delete', async (_event, relativePath: unknown): Promise<ProjectSnapshot> => {
    const target = await resolveProjectPath(requireProject(), ensureString(relativePath, '文件路径'), { mustExist: true })
    await shell.trashItem(target)
    return snapshot()
  })

  ipcMain.handle('file:import', async (_event, targetPath: unknown): Promise<ProjectSnapshot | null> => {
    const root = requireProject()
    const targetValue = ensureString(targetPath, '目标目录')
    const targetDirectory = targetValue
      ? await resolveProjectPath(root, targetValue, { mustExist: true })
      : root
    const targetStat = await stat(targetDirectory)
    if (!targetStat.isDirectory()) throw new Error('导入目标不是文件夹')
    const choice = await dialog.showOpenDialog(mainWindow!, {
      title: '导入图片或论文文件',
      properties: ['openFile', 'multiSelections'],
    })
    if (choice.canceled) return null
    for (const source of choice.filePaths) {
      const destination = await uniqueDestination(targetDirectory, path.basename(source))
      await copyFile(source, destination)
    }
    return snapshot()
  })

  ipcMain.handle('file:reveal', async (_event, relativePath: unknown): Promise<void> => {
    const target = await resolveProjectPath(requireProject(), ensureString(relativePath, '文件路径'), { mustExist: true })
    shell.showItemInFolder(target)
  })

  ipcMain.handle('compiler:detect', async (): Promise<CompilerInfo[]> => getCompilers(true))
  ipcMain.handle('compiler:run', async (_event, request: CompileRequest) => {
    const root = requireProject()
    const result = await compileLatex(root, request, await getCompilers())
    if (result.success && result.pdfBase64) {
      lastPdf = {
        data: Buffer.from(result.pdfBase64, 'base64'),
        suggestedName: `${path.parse(request.path).name}.pdf`,
      }
    }
    return result
  })
  ipcMain.handle('compiler:stop', (): boolean => stopCompilation())
  ipcMain.handle('compiler:save-pdf', async (): Promise<string | null> => {
    if (!lastPdf) throw new Error('请先成功编译一次论文')
    const choice = await dialog.showSaveDialog(mainWindow!, {
      title: '导出 PDF',
      defaultPath: lastPdf.suggestedName,
      filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
    })
    if (choice.canceled || !choice.filePath) return null
    await writeFile(choice.filePath, lastPdf.data)
    return choice.filePath
  })
}

async function restoreRecentProject(): Promise<void> {
  const settings = await readSettings()
  if (!settings.recentProject) return
  try {
    const recentStat = await stat(settings.recentProject)
    if (recentStat.isDirectory()) projectRoot = settings.recentProject
  } catch {
    await writeSettings({})
  }
}

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 920,
    minWidth: 980,
    minHeight: 640,
    show: false,
    backgroundColor: '#f6f7f4',
    title: 'PaperTeX',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = process.env.VITE_DEV_SERVER_URL
    if (!allowed || !url.startsWith(allowed)) event.preventDefault()
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    await mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()
if (!hasSingleInstanceLock) app.quit()

app.on('second-instance', () => {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
})

app.whenReady().then(async () => {
  if (process.platform === 'win32') app.setAppUserModelId('io.github.porply1.papertex')
  await restoreRecentProject()
  registerIpc()
  createApplicationMenu()
  await createWindow()

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) await createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  stopCompilation()
})
