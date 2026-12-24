import { mkdir, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { chineseMainTex, englishMainTex, referencesBib } from '../templates'

export async function createProjectFiles(
  root: string,
  template: 'chinese' | 'english',
  overwrite = false,
) {
  await mkdir(root, { recursive: true })
  if (!overwrite && (await readdir(root)).length > 0) {
    throw new Error('项目目录非空，请指定空目录或新目录')
  }
  const options = { encoding: 'utf8', flag: overwrite ? 'w' : 'wx' } as const
  await mkdir(path.join(root, 'figures'), { recursive: true })
  await writeFile(path.join(root, 'main.tex'), template === 'chinese' ? chineseMainTex : englishMainTex, options)
  await writeFile(path.join(root, 'references.bib'), referencesBib, options)
}
