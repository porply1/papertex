import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const entry = fileURLToPath(new URL('../bin/papertex.cjs', import.meta.url))

function run(args, expectedStatus = 0, env = process.env) {
  const child = spawnSync(process.execPath, [entry, ...args, '--json'], {
    encoding: 'utf8', env, timeout: 60_000,
  })
  assert.equal(child.status, expectedStatus, child.error?.message ?? child.stdout + child.stderr)
  const response = JSON.parse(child.stdout)
  assert.equal(response.schemaVersion, 1)
  assert.equal(response.ok, expectedStatus === 0)
  assert.equal('pdfBase64' in response, false)
  return response
}

async function workspace(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'PaperTeX CLI '))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

test('help and invalid commands use the same JSON envelope', () => {
  assert.match(run(['--help']).message, /check/)
  for (const args of [['delete'], ['check', '--force'], ['build', '--engine', 'foo'], ['init'], ['--bad']]) {
    assert.equal(run(args, 2).code, 'USAGE')
  }
})

test('reports missing engines without starting Electron', () => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'PATH'))
  env.PATH = ''
  assert.equal(run(['doctor'], 3, env).code, 'NO_ENGINE')
})

test('init, inspect and repeat without overwriting user work', async (t) => {
  const dir = await workspace(t)
  const main = path.join(dir, 'main.tex')
  assert.equal(run(['init', dir]).main, 'main.tex')
  assert.match(await readFile(main, 'utf8'), /ctexart/)
  await writeFile(main, 'draft')
  run(['init', dir, '--template', 'english'], 4)
  assert.equal(await readFile(main, 'utf8'), 'draft')
  await mkdir(path.join(dir, 'sections'))
  await writeFile(path.join(dir, 'sections', 'a.tex'), '')
  const info = run(['info', dir])
  assert.equal(info.main, 'main.tex')
  assert.deepEqual(info.sources.sort(), ['main.tex', 'sections/a.tex'])
})

test('rejects paths outside the project and non-PDF outputs', async (t) => {
  const dir = await workspace(t)
  for (const args of [['check', dir, '--main', '../outside.tex'], ['build', dir, '--out', '../bad.pdf'],
    ['build', dir, '--out', 'main.tex', '--force']]) {
    assert.equal(run(args, 4).code, 'IO_ERROR')
  }
  assert.deepEqual(await readdir(dir), [])
})

test('real pdfLaTeX run, diagnostics, repair, and safe PDF replacement', async (t) => {
  if (spawnSync('pdflatex', ['--version']).status !== 0) return t.skip('pdfLaTeX unavailable')
  const dir = await workspace(t)
  const src = path.join(dir, 'parts', 'paper.tex')
  await mkdir(path.dirname(src))
  const options = [dir, '--main', 'parts/paper.tex', '--engine', 'pdflatex']
  const good = String.raw`\documentclass{article}
\begin{document}
Hello
\end{document}`
  await writeFile(src, good.replace('Hello', '\\UndefinedPaperTeXCommand'))
  const error = run(['check', ...options], 1)
  assert.ok(error.diagnostics.some(d => d.file === 'parts/paper.tex' && d.line === 3))
  await writeFile(src, good)
  run(['check', ...options])
  assert.deepEqual(await readdir(path.dirname(src)), ['paper.tex'])
  const pdf = path.join(dir, 'parts', 'paper.pdf')
  await writeFile(pdf, 'previous')
  assert.equal(run(['build', ...options], 4).code, 'ALREADY_EXISTS')
  assert.equal(await readFile(pdf, 'utf8'), 'previous')
  assert.equal(run(['build', ...options, '--force']).output, 'parts/paper.pdf')
  const built = await readFile(pdf)
  assert.equal(built.subarray(0, 5).toString(), '%PDF-')
  await writeFile(src, good.replace('Hello', '\\UndefinedPaperTeXCommand'))
  run(['build', ...options, '--force'], 1)
  assert.deepEqual(await readFile(pdf), built)
})
