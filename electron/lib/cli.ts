import { mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import type { CompileEngine, CompilerInfo, Diagnostic } from '../../shared/contracts'
import { chooseEngine, compileLatex, detectCompilers } from './compiler'
import { createProjectFiles } from './create-project'
import { resolveProjectPath } from './path-safety'
import { readTree, toRelative } from './project-tree'

const help = `PaperTeX — local LaTeX tools for people and agents
  papertex doctor [--engine NAME]
  papertex init DIR [--template chinese|english]
  papertex info [DIR]
  papertex check [DIR] [--main main.tex] [--engine NAME]
  papertex build [DIR] [--main main.tex] [--engine NAME] [--out main.pdf] [--force]

All commands accept --json. Use --version to print the installed version. Paths for --main and --out are relative to DIR.
Engines: auto, latexmk, xelatex, pdflatex, tectonic. Default DIR is the current directory.
check compiles in a temporary directory. build writes a PDF only on success.
Exit codes: 0 success, 1 compilation failed, 2 usage, 3 missing engine, 4 filesystem error.`

interface Result {
  schemaVersion: 1
  command: string
  ok: boolean
  code: string
  message: string
  root?: string
  main?: string
  sources?: string[]
  engine?: string
  compilers?: CompilerInfo[]
  diagnostics?: Diagnostic[]
  durationMs?: number
  output?: string
  logTail?: string
}

const allowed: Record<string, string[]> = {
  doctor: ['engine'],
  init: ['template'],
  info: [],
  check: ['main', 'engine'],
  build: ['main', 'engine', 'out', 'force'],
}

function isEngine(name: string): name is CompileEngine {
  return ['auto', 'latexmk', 'xelatex', 'pdflatex', 'tectonic'].includes(name)
}

async function outputPath(root: string, name: string) {
  if (path.extname(name).toLowerCase() !== '.pdf') throw new Error('输出文件必须是 PDF')
  const directory = await resolveProjectPath(root, path.dirname(name), { mustExist: true, allowRoot: true })
  return path.join(directory, path.basename(name))
}

async function writePdf(destination: string, data: Buffer, force: boolean) {
  if (!force) return writeFile(destination, data, { flag: 'wx' })
  // Replace the directory entry only after the new PDF has been written.
  const temp = await mkdtemp(path.join(path.dirname(destination), '.papertex-'))
  try {
    const draft = path.join(temp, 'output.pdf')
    await writeFile(draft, data)
    await rename(draft, destination)
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

export async function runCli(argv: string[]) {
  let command = 'help'
  function reply(exitCode: number, code: string, message: string, details: Partial<Result> = {}) {
    const result: Result = { schemaVersion: 1, command, ok: exitCode === 0, code, message, ...details }
    return { exitCode, result }
  }

  try {
    const { values, positionals } = parseArgs({
      args: argv, allowPositionals: true,
      options: {
        json: { type: 'boolean' }, version: { type: 'boolean', short: 'v' },
        help: { type: 'boolean', short: 'h' },
        force: { type: 'boolean' }, out: { type: 'string' },
        template: { type: 'string' }, main: { type: 'string' }, engine: { type: 'string' },
      },
    })
    if (values.version) {
      command = 'version'
      return reply(0, 'OK', require('../../package.json').version)
    }
    command = positionals[0] ?? 'help'
    if (values.help || command === 'help') return reply(0, 'OK', help)
    if (!Object.hasOwn(allowed, command) || positionals.length > 2 ||
        (command === 'doctor' && positionals.length > 1) ||
        (command === 'init' && !positionals[1])) {
      return reply(2, 'USAGE', help)
    }
    for (const flag of Object.keys(values)) {
      if (flag !== 'json' && !allowed[command].includes(flag)) {
        return reply(2, 'USAGE', `Unexpected flag for ${command}: --${flag}`)
      }
    }

    const directory = path.resolve(positionals[1] ?? '.')
    const engine = values.engine ?? 'auto'
    if (!isEngine(engine)) return reply(2, 'USAGE', `Unknown engine: ${engine}`)
    if (command === 'doctor') {
      const compilers = await detectCompilers()
      const selected = chooseEngine(engine, compilers)
      return selected
        ? reply(0, 'OK', `可用编译器：${selected}`, { compilers, engine: selected })
        : reply(3, 'NO_ENGINE', `没有可用的编译器：${engine}`, { compilers })
    }
    if (command === 'init') {
      const template = values.template ?? 'chinese'
      if (template !== 'chinese' && template !== 'english') return reply(2, 'USAGE', 'Unknown template')
      await createProjectFiles(directory, template)
      return reply(0, 'OK', '已创建论文项目', { root: directory, main: 'main.tex' })
    }

    const root = await realpath(directory)
    if (command === 'info') {
      const sources: string[] = []
      function collect(nodes: Awaited<ReturnType<typeof readTree>>) {
        for (const node of nodes) {
          if (node.children) collect(node.children)
          else if (node.kind === 'file' && /\.tex$/i.test(node.path)) sources.push(node.path)
        }
      }
      collect(await readTree(root))
      const main = sources.find((name) => name.toLowerCase() === 'main.tex') ?? sources[0]
      return reply(0, 'OK', `找到 ${sources.length} 个 TeX 文件`, { root, main, sources })
    }

    const main = values.main ?? 'main.tex'
    const output = command === 'build' ? await outputPath(root, values.out ?? main.replace(/\.tex$/i, '.pdf')) : undefined
    const result = await compileLatex(root, { path: main, engine })
    const { diagnostics, durationMs, message } = result
    const details = { root, main, engine: result.engine, diagnostics, durationMs }
    if (!result.engine) return reply(3, 'NO_ENGINE', message ?? result.log, details)
    if (!result.success || !result.pdfBase64) {
      return reply(1, 'COMPILE_FAILED', message ?? '编译失败', {
        ...details, logTail: diagnostics.some((item) => item.severity === 'error') ? undefined : result.log.slice(-2000),
      })
    }
    if (output) await writePdf(output, Buffer.from(result.pdfBase64, 'base64'), values.force ?? false)
    return reply(0, 'OK', '编译成功', { ...details, output: output && toRelative(root, output) })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const code = (error as NodeJS.ErrnoException).code
    if (code?.startsWith('ERR_PARSE_ARGS')) return reply(2, 'USAGE', message)
    return reply(4, code === 'EEXIST' ? 'ALREADY_EXISTS' : 'IO_ERROR', message)
  }
}

export function formatResult(result: Result): string {
  const lines = [result.message]
  if (result.root) lines.push(result.root)
  if (result.output) lines.push(result.output)
  for (const file of result.sources ?? []) lines.push(file)
  for (const item of result.compilers ?? []) {
    lines.push(`${item.id}: ${item.available ? item.version ?? 'OK' : item.unavailableReason ?? '未检测到'}`)
  }
  for (const d of result.diagnostics ?? []) {
    lines.push(`${d.file ?? result.main}:${d.line ?? '?'}: ${d.severity}: ${d.message}`)
  }
  if (result.logTail) lines.push(result.logTail)
  return lines.join('\n')
}
