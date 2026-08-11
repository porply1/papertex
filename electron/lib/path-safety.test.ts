import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resolveProjectPath, validateEntryName } from './path-safety'

const temporaryDirectories: string[] = []

async function temporaryDirectory(prefix: string): Promise<string> {
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix))
  temporaryDirectories.push(directory)
  return directory
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })))
})

describe('validateEntryName', () => {
  it('accepts normal LaTeX file names', () => {
    expect(validateEntryName(' chapter-01.tex ')).toBe('chapter-01.tex')
  })

  it.each(['', '..', '../secret', 'a/b.tex', 'bad?.tex', 'CON', 'aux.tex', 'trailing.'])('rejects unsafe name %s', (name) => {
    expect(() => validateEntryName(name)).toThrow()
  })
})

describe('resolveProjectPath', () => {
  it('resolves an existing project file', async () => {
    const root = await temporaryDirectory('papertex-root-')
    await mkdir(path.join(root, 'chapters'))
    await writeFile(path.join(root, 'chapters', 'intro.tex'), 'hello')
    await expect(resolveProjectPath(root, 'chapters/intro.tex', { mustExist: true }))
      .resolves.toBe(path.join(root, 'chapters', 'intro.tex'))
  })

  it('blocks parent traversal and absolute paths', async () => {
    const root = await temporaryDirectory('papertex-root-')
    await expect(resolveProjectPath(root, '../secret.tex')).rejects.toThrow('超出了当前项目')
    await expect(resolveProjectPath(root, '/etc/passwd')).rejects.toThrow('相对路径')
  })

  it('blocks symlinks that escape the project', async () => {
    const root = await temporaryDirectory('papertex-root-')
    const outside = await temporaryDirectory('papertex-outside-')
    await writeFile(path.join(outside, 'secret.tex'), 'secret')
    if (process.platform === 'win32') {
      await symlink(outside, path.join(root, 'linked'), 'junction')
      await expect(resolveProjectPath(root, 'linked/secret.tex', { mustExist: true })).rejects.toThrow('符号链接')
    } else {
      await symlink(path.join(outside, 'secret.tex'), path.join(root, 'linked.tex'))
      await expect(resolveProjectPath(root, 'linked.tex', { mustExist: true })).rejects.toThrow('符号链接')
    }
  })
})
