import { execFileSync } from 'node:child_process'
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const { version, license, repository, engines } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const stage = await mkdtemp(path.join(os.tmpdir(), 'papertex-cli-'))
try {
  const files = [
    'LICENSE', 'bin/papertex.cjs', 'dist-electron/cli.js', 'dist-electron/templates.js',
    ...['cli', 'compiler', 'create-project', 'diagnostics', 'path-safety', 'project-tree']
      .map(name => `dist-electron/lib/${name}.js`),
  ]
  for (const file of files) {
    await mkdir(path.dirname(path.join(stage, file)), { recursive: true })
    await copyFile(path.join(root, file), path.join(stage, file))
  }
  await chmod(path.join(stage, 'bin/papertex.cjs'), 0o755)
  await copyFile(path.join(root, 'docs/cli.md'), path.join(stage, 'README.md'))
  const manifest = {
    name: 'papertex-cli', version: `${version}-dev.0`, private: true,
    license, repository, engines, bin: { papertex: 'bin/papertex.cjs' },
  }
  await writeFile(path.join(stage, 'package.json'), JSON.stringify(manifest, null, 2))
  const output = path.join(root, 'release')
  await mkdir(output, { recursive: true })
  execFileSync(process.execPath, [process.env.npm_execpath, 'pack', '--ignore-scripts', '--pack-destination', output], {
    cwd: stage, stdio: 'inherit',
  })
} finally {
  await rm(stage, { recursive: true, force: true })
}
