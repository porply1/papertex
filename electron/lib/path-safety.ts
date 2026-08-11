import { constants } from 'node:fs'
import { access, lstat, realpath } from 'node:fs/promises'
import path from 'node:path'

function isInside(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate)
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
}

export function validateEntryName(name: string): string {
  const clean = name.trim()
  if (!clean || clean === '.' || clean === '..') {
    throw new Error('名称不能为空，也不能是 . 或 ..')
  }
  if (/[\\/\0]/.test(clean)) {
    throw new Error('名称不能包含路径分隔符')
  }
  if (/^[. ]+$/.test(clean) || /[<>:"|?*]/.test(clean)) {
    throw new Error('名称包含系统不允许的字符')
  }
  if (/[. ]$/.test(clean)) {
    throw new Error('Windows 文件名不能以句点或空格结尾')
  }
  const windowsStem = clean.split('.')[0].toUpperCase()
  if (/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/.test(windowsStem)) {
    throw new Error('该名称是 Windows 系统保留名称')
  }
  return clean
}

export async function resolveProjectPath(
  projectRoot: string,
  relativePath: string,
  options: { mustExist?: boolean; allowRoot?: boolean } = {},
): Promise<string> {
  if (path.isAbsolute(relativePath)) {
    throw new Error('只允许使用项目内的相对路径')
  }

  const root = await realpath(projectRoot)
  const target = path.resolve(root, relativePath || '.')
  if (!isInside(root, target) || (!options.allowRoot && target === root)) {
    throw new Error('目标路径超出了当前项目')
  }

  try {
    const actual = await realpath(target)
    if (!isInside(root, actual)) {
      throw new Error('符号链接指向了项目外部')
    }
    return actual
  } catch (error) {
    if (options.mustExist) {
      throw error
    }

    const parent = await realpath(path.dirname(target))
    if (!isInside(root, parent)) {
      throw new Error('目标目录超出了当前项目')
    }
    return target
  }
}

export async function isReadableFile(filePath: string): Promise<boolean> {
  try {
    const stat = await lstat(filePath)
    await access(filePath, constants.R_OK)
    return stat.isFile() && !stat.isSymbolicLink()
  } catch {
    return false
  }
}
