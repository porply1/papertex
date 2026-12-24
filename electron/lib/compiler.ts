import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { CompileRequest, CompileResult, CompilerInfo } from '../../shared/contracts'
import { parseLatexDiagnostics } from './diagnostics'
import { resolveProjectPath } from './path-safety'

const MAX_LOG_BYTES = 4 * 1024 * 1024
const COMPILE_TIMEOUT_MS = 90_000

interface CommandResult {
  code: number | null
  output: string
  timedOut: boolean
  canceled: boolean
}

interface CompilerCommand {
  id: CompilerInfo['id']
  label: string
  versionArgs: string[]
}

const compilerCommands: CompilerCommand[] = [
  { id: 'latexmk', label: 'latexmk', versionArgs: ['--version'] },
  { id: 'xelatex', label: 'XeLaTeX', versionArgs: ['--version'] },
  { id: 'pdflatex', label: 'pdfLaTeX', versionArgs: ['--version'] },
  { id: 'tectonic', label: 'Tectonic', versionArgs: ['--version'] },
]

let activeProcess: ChildProcessWithoutNullStreams | null = null
let canceledByUser = false

function terminateProcess(child: ChildProcessWithoutNullStreams, force = false): void {
  if (process.platform === 'win32' && child.pid) {
    const killer = spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
      shell: false,
      windowsHide: true,
      stdio: 'ignore',
    })
    killer.unref()
    return
  }
  child.kill(force ? 'SIGKILL' : 'SIGTERM')
}

function appendLimited(current: string, chunk: Buffer): string {
  if (Buffer.byteLength(current) >= MAX_LOG_BYTES) return current
  const remaining = MAX_LOG_BYTES - Buffer.byteLength(current)
  return current + chunk.subarray(0, remaining).toString('utf8')
}

function runCommand(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
): Promise<CommandResult> {
  return new Promise((resolve) => {
    let output = ''
    let timedOut = false
    let settled = false
    let child: ChildProcessWithoutNullStreams

    try {
      child = spawn(command, args, {
        cwd,
        shell: false,
        windowsHide: true,
        env: { ...process.env, max_print_line: '2000' },
      })
    } catch (error) {
      resolve({ code: null, output: String(error), timedOut: false, canceled: false })
      return
    }

    activeProcess = child
    const timer = setTimeout(() => {
      timedOut = true
      terminateProcess(child)
      if (process.platform !== 'win32') {
        setTimeout(() => terminateProcess(child, true), 2_000).unref()
      }
    }, timeoutMs)

    child.stdout.on('data', (chunk: Buffer) => {
      output = appendLimited(output, chunk)
    })
    child.stderr.on('data', (chunk: Buffer) => {
      output = appendLimited(output, chunk)
    })
    child.on('error', (error) => {
      output += `\n${error.message}`
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const wasCanceled = canceledByUser
      activeProcess = null
      resolve({ code, output, timedOut, canceled: wasCanceled })
    })
  })
}

async function inspectCompiler(command: CompilerCommand): Promise<CompilerInfo> {
  const result = await runCommand(command.id, command.versionArgs, process.cwd(), 4_000)
  const firstLine = result.output.split(/\r?\n/).find(Boolean)?.trim()
  return {
    id: command.id,
    label: command.label,
    available: result.code === 0,
    version: result.code === 0 ? firstLine : undefined,
  }
}

export async function detectCompilers(): Promise<CompilerInfo[]> {
  const results: CompilerInfo[] = []
  for (const command of compilerCommands) {
    results.push(await inspectCompiler(command))
  }
  return resolveCompilerDependencies(results)
}

export function resolveCompilerDependencies(results: CompilerInfo[]): CompilerInfo[] {
  // Our latexmk command always runs with -xelatex, even for English projects.
  if (results.some((item) => item.id === 'xelatex' && item.available)) return results
  return results.map((item) => item.id === 'latexmk' && item.available
    ? { ...item, available: false, unavailableReason: '已检测到 latexmk，缺少 XeLaTeX' }
    : item)
}

export function chooseEngine(requested: CompileRequest['engine'], available: CompilerInfo[]): CompilerInfo['id'] | null {
  if (requested !== 'auto') {
    return available.find((item) => item.id === requested && item.available)?.id ?? null
  }
  return available.find((item) => item.available)?.id ?? null
}

function buildArgs(engine: CompilerInfo['id'], sourceName: string, outputDir: string, isMiKTeX: boolean): string[] {
  if (engine === 'tectonic') {
    return ['--keep-logs', '--synctex', '--outdir', outputDir, sourceName]
  }

  const common = [
    '-interaction=nonstopmode',
    '-file-line-error',
    '-synctex=1',
    '-halt-on-error',
    '-no-shell-escape',
  ]
  if (engine === 'latexmk') {
    const miktexEngine = isMiKTeX ? ['-pdfxelatex=xelatex --enable-installer %O %S'] : []
    return ['-xelatex', ...miktexEngine, ...common, `-outdir=${outputDir}`, sourceName]
  }
  return [...(isMiKTeX ? ['--enable-installer'] : []), ...common, `-output-directory=${outputDir}`, sourceName]
}

export async function compileLatex(
  projectRoot: string,
  request: CompileRequest,
  compilers?: CompilerInfo[],
): Promise<CompileResult> {
  const startedAt = Date.now()
  if (activeProcess) {
    return {
      success: false,
      log: '已有编译任务正在运行。',
      durationMs: 0,
      diagnostics: [],
      message: '已有编译任务正在运行',
    }
  }

  const sourcePath = await resolveProjectPath(projectRoot, request.path, { mustExist: true })
  if (path.extname(sourcePath).toLowerCase() !== '.tex') {
    throw new Error('主文档必须是 .tex 文件')
  }
  const sourceStat = await stat(sourcePath)
  if (!sourceStat.isFile()) throw new Error('主文档不是文件')

  const detected = compilers ?? (await detectCompilers())
  const engine = chooseEngine(request.engine, detected)
  if (!engine) {
    const reason = detected.find((item) => item.unavailableReason && (request.engine === 'auto' || item.id === request.engine))?.unavailableReason
    return {
      success: false,
      log: reason ?? '未检测到可用的 LaTeX 编译器。请安装 TeX Live、MiKTeX 或 Tectonic，安装后重启 PaperTeX。',
      durationMs: Date.now() - startedAt,
      diagnostics: [],
      message: reason ?? (request.engine === 'auto' ? '未检测到 LaTeX 编译器' : `未检测到 ${request.engine}`),
    }
  }

  canceledByUser = false
  const outputDir = await mkdtemp(path.join(os.tmpdir(), 'papertex-compile-'))
  const cwd = path.dirname(sourcePath)
  const basename = path.basename(sourcePath)
  const sourceName = basename.startsWith('-') ? `./${basename}` : basename
  const isMiKTeX = detected.some((item) => item.available && /miktex/i.test(item.version ?? ''))
  const commandLabel = `${engine} ${buildArgs(engine, sourceName, outputDir, isMiKTeX).join(' ')}`
  let combinedLog = `$ ${commandLabel}\n\n`

  try {
    const passes = engine === 'xelatex' || engine === 'pdflatex' ? 2 : 1
    let lastResult: CommandResult | null = null
    for (let pass = 0; pass < passes; pass += 1) {
      const result = await runCommand(engine, buildArgs(engine, sourceName, outputDir, isMiKTeX), cwd, COMPILE_TIMEOUT_MS)
      combinedLog += result.output
      lastResult = result
      if (result.code !== 0 || result.canceled || result.timedOut) break
      if (passes > 1 && pass === 0) combinedLog += '\n\n--- 第二遍编译 ---\n\n'
    }

    const durationMs = Date.now() - startedAt
    const pdfPath = path.join(outputDir, `${path.parse(sourceName).name}.pdf`)
    let pdfBase64: string | undefined
    try {
      pdfBase64 = (await readFile(pdfPath)).toString('base64')
    } catch {
      pdfBase64 = undefined
    }

    const canceled = lastResult?.canceled ?? false
    const timedOut = lastResult?.timedOut ?? false
    if (timedOut) combinedLog += '\n\n编译超过 90 秒，已自动停止。'
    if (canceled) combinedLog += '\n\n编译已由用户停止。'
    const success = lastResult?.code === 0 && Boolean(pdfBase64) && !canceled && !timedOut

    return {
      success,
      canceled,
      engine,
      log: combinedLog,
      durationMs,
      pdfBase64,
      diagnostics: parseLatexDiagnostics(combinedLog, projectRoot, cwd),
      message: success ? '编译成功' : canceled ? '编译已停止' : timedOut ? '编译超时' : '编译失败',
    }
  } finally {
    await rm(outputDir, { recursive: true, force: true })
    activeProcess = null
    canceledByUser = false
  }
}

export function stopCompilation(): boolean {
  if (!activeProcess) return false
  canceledByUser = true
  const child = activeProcess
  terminateProcess(child)
  if (process.platform !== 'win32') {
    setTimeout(() => terminateProcess(child, true), 2_000).unref()
  }
  return true
}
