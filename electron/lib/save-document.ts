import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** Compare against the exact version the editor last loaded or saved. */
export async function saveDocument(
  file: string,
  expected: string,
  draft: string,
  confirmBackup: () => Promise<boolean>,
): Promise<string | null> {
  const bytes = await readFile(file)
  const disk = bytes.toString('utf8')
  if (disk === draft) return null

  let backup: string | null = null
  if (disk !== expected) {
    if (!await confirmBackup()) throw new Error('磁盘文件已更改，编辑器中的修改仍保留在当前标签页')
    const name = `${path.basename(file)}.${Date.now()}.bak`
    const destination = path.join(path.dirname(file), name)
    // The user may have spent some time reading the prompt. Never replace
    // edits made while it was open or overwrite an existing backup.
    if (!(await readFile(file)).equals(bytes)) {
      throw new Error('确认期间文件又发生了变化，请重新保存')
    }
    await writeFile(destination, bytes, { flag: 'wx' })
    backup = name
  }
  await writeFile(file, draft, 'utf8')
  return backup
}
