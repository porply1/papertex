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
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { createApplicationMenu } from './menu'
import { saveDocument } from './lib/save-document'
import { readTree, toRelative } from './lib/project-tree'
import { compileLatex, detectCompilers, stopCompilation } from './lib/compiler'
import { resolveProjectPath, validateEntryName } from './lib/path-safety'
import { createProjectFiles } from './lib/create-project'
import type {
  AssetResult,
  CompileRequest,
  CompilerInfo,
  FileNode,
  InitialState,
  MenuAction,
  ProjectInfo,
  ProjectSnapshot,
} from '../shared/contracts'

app.setName('PaperTeX')

const MAX_TEXT_FILE_SIZE = 10 * 1024 * 1024
const MAX_ASSET_SIZE = 30 * 1024 * 1024
let mainWindow: BrowserWindow | null = null
let closing = false
let quitting = false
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

function projectInfo(root: string): ProjectInfo {
  return { name: path.basename(root), path: root }
}

async function snapshot(root = requireProject()): Promise<ProjectSnapshot> {
  return { project: projectInfo(root), tree: await readTree(root) }
}

async function setProject(root: string): Promise<ProjectSnapshot> {
  const rootStat = await stat(root)
  if (!rootStat.isDirectory()) throw new Error('选择的路径不是文件夹')
  const nextRoot = await realpath(root)
  const result = await snapshot(nextRoot)
  await writeSettings({ recentProject: nextRoot })
  projectRoot = nextRoot
  lastPdf = null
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

function registerIpc(): void {
  ipcMain.on('app:finish-pending-close', async (event, saved: unknown) => {
    const win = mainWindow
    if (!win || event.sender !== win.webContents) return
    const resumeQuit = quitting
    const resumeClose = closing
    closing = quitting = false
    if (saved !== true) {
      if (!resumeClose && !resumeQuit) return
      const choice = await dialog.showMessageBox(win, {
        type: 'warning',
        message: '部分修改未能保存',
        detail: '可以返回编辑器复制未保存的内容或重试。放弃修改会永久丢失尚未写入磁盘的内容。',
        buttons: ['返回编辑器', '放弃未保存的修改并关闭'],
        defaultId: 0,
        cancelId: 0,
      })
      if (choice.response === 1 && !win.isDestroyed()) {
        win.destroy()
        if (resumeQuit) app.quit()
      }
      return
    }
    if (resumeQuit) app.quit()
    else if (resumeClose) win.close()
    else win.reload()
  })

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

      await createProjectFiles(target, template, nonEmpty)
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
    async (_event, relativePath: unknown, content: unknown, expected: unknown): Promise<string | null> => {
      const target = await resolveProjectPath(requireProject(), ensureString(relativePath, '文件路径'), { mustExist: true })
      const text = ensureString(content, '文件内容')
      if (Buffer.byteLength(text, 'utf8') > MAX_TEXT_FILE_SIZE) throw new Error('文本文件超过 10 MB，拒绝保存')
      if ((await stat(target)).size > MAX_TEXT_FILE_SIZE) throw new Error('磁盘文件超过 10 MB，无法安全比较')
      return saveDocument(target, ensureString(expected, '原始内容'), text, async () => {
        const choice = await dialog.showMessageBox(mainWindow!, {
          type: 'warning',
          title: '文件已被其他程序修改',
          message: `“${relativePath}”的磁盘内容已改变`,
          detail: '取消会保留磁盘内容和当前编辑。继续保存会先在同一目录备份磁盘版本为 .bak 文件，再写入编辑器中的内容。',
          buttons: ['取消保存', '备份磁盘版本并保存'],
          defaultId: 0,
          cancelId: 0,
        })
        return choice.response === 1
      })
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
    if (root === projectRoot && result.success && result.pdfBase64) {
      lastPdf = {
        data: Buffer.from(result.pdfBase64, 'base64'),
        suggestedName: `${path.parse(request.path).name}.pdf`,
      }
    }
    return result
  })
  ipcMain.handle('compiler:stop', (): boolean => stopCompilation())
  ipcMain.handle('compiler:save-pdf', async (): Promise<string | null> => {
    const pdf = lastPdf
    if (!pdf) throw new Error('请先成功编译一次论文')
    const choice = await dialog.showSaveDialog(mainWindow!, {
      title: '导出 PDF',
      defaultPath: pdf.suggestedName,
      filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
    })
    if (choice.canceled || !choice.filePath) return null
    await writeFile(choice.filePath, pdf.data)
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
  mainWindow.on('close', () => { closing = true })
  mainWindow.on('closed', () => {
    closing = false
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
  createApplicationMenu(sendMenuAction)
  await createWindow()

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) await createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  quitting = true
  stopCompilation()
})
