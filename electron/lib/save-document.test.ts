import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveDocument } from './save-document'

describe('saveDocument', () => {
  let root: string
  let file: string

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'papertex-save-'))
    file = path.join(root, 'main.tex')
    await writeFile(file, 'external text')
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    await rm(root, { recursive: true, force: true })
  })

  it('saves matching versions and accepts identical edits without prompts', async () => {
    const confirm = vi.fn(async () => false)
    await saveDocument(file, 'external text', 'changed', confirm)
    await saveDocument(file, 'older', 'changed', confirm)
    expect(await readFile(file, 'utf8')).toBe('changed')
    expect(confirm).not.toHaveBeenCalled()
  })

  it('leaves external edits in place after cancellation', async () => {
    await expect(saveDocument(file, 'original', 'draft', async () => false)).rejects.toThrow('磁盘文件')
    expect(await readFile(file, 'utf8')).toBe('external text')
    expect(await readdir(root)).toEqual(['main.tex'])
  })

  it('preserves a copy alongside the original when explicitly confirmed', async () => {
    const name = await saveDocument(file, 'original', 'draft', async () => true)
    expect(name).toMatch(/^main\.tex\.\d+\.bak$/)
    expect(await readFile(path.join(root, name!), 'utf8')).toBe('external text')
    expect(await readFile(file, 'utf8')).toBe('draft')
  })

  it('does not overwrite a newer change made during confirmation', async () => {
    await expect(saveDocument(file, 'original', 'draft', async () => {
      await writeFile(file, 'newer text')
      return true
    })).rejects.toThrow('确认期间')
    expect(await readFile(file, 'utf8')).toBe('newer text')
  })

  it('does not write the original if a backup cannot be created', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1234)
    await writeFile(file + '.1234.bak', 'previous')
    await expect(saveDocument(file, 'old', 'draft', async () => true)).rejects.toMatchObject({ code: 'EEXIST' })
    expect(await readFile(file, 'utf8')).toBe('external text')
    expect(await readFile(file + '.1234.bak', 'utf8')).toBe('previous')
  })
})
