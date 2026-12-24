import { useCallback, useEffect, useRef, useState } from 'react'
import type { EditorTab } from '../types'
import { baseName, isImageFile, isTextFile } from '../lib/files'
import { createSaveQueue, type SaveStatus } from '../lib/saveQueue'
import { errorMessage, type Notify } from './useNotifications'

export function useEditorTabs(notify: Notify) {
  const [tabs, setTabs] = useState<EditorTab[]>([])
  const tabsRef = useRef<EditorTab[]>([])
  const [activePath, setActivePath] = useState<string | null>(null)
  const generation = useRef(0)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')

  const updateTabs = useCallback((update: (tabs: EditorTab[]) => EditorTab[]) => {
    tabsRef.current = update(tabsRef.current)
    setTabs(tabsRef.current)
  }, [])

  const [queue] = useState(() => createSaveQueue({
    write: (path, content) => window.papertex.writeTextFile(path, content),
    saved: (path) => updateTabs((tabs) => tabs.map((tab) => tab.path === path ? { ...tab, dirty: false } : tab)),
    error: (path, error) => notify(`保存 ${path} 失败：${errorMessage(error)}`, 'error'),
    status: setSaveStatus,
  }))
  useEffect(() => {
    let flushing = false
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!queue.hasPending()) return
      // Electron cannot await a promise in beforeunload. Cancel this attempt
      // and resume the original close or quit only after the writes settle.
      event.preventDefault()
      event.returnValue = false
      if (flushing) return
      flushing = true
      void queue.flushAll().then(
        () => window.papertex.finishPendingClose(true),
        () => window.papertex.finishPendingClose(false),
      ).finally(() => { flushing = false })
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      queue.dispose()
    }
  }, [queue])

  const resetTabs = useCallback(() => {
    generation.current++
    queue.dispose()
    updateTabs(() => [])
    setActivePath(null)
    setSaveStatus('saved')
  }, [queue, updateTabs])

  const loadPath = useCallback(async (filePath: string) => {
    const project = generation.current
    const existing = tabsRef.current.find((tab) => tab.path === filePath)
    if (existing) {
      setActivePath(filePath)
      return
    }
    try {
      let tab: EditorTab
      if (isTextFile(filePath)) {
        tab = { path: filePath, name: baseName(filePath), kind: 'text', content: await window.papertex.readTextFile(filePath), dirty: false }
      } else if (isImageFile(filePath)) {
        const asset = await window.papertex.readAsset(filePath)
        tab = { path: filePath, name: baseName(filePath), kind: 'image', content: asset.dataUrl, mime: asset.mime, dirty: false }
      } else {
        tab = { path: filePath, name: baseName(filePath), kind: 'unsupported', content: '', dirty: false }
      }
      if (project !== generation.current) return
      updateTabs((items) => items.some((item) => item.path === filePath) ? items : [...items, tab])
      setActivePath(filePath)
    } catch (error) {
      notify(`无法打开文件：${errorMessage(error)}`, 'error')
    }
  }, [notify, updateTabs])

  const handleEditorChange = useCallback((filePath: string, content: string) => {
    updateTabs((items) => items.map((item) => item.path === filePath ? { ...item, content, dirty: true } : item))
    queue.schedule(filePath, content)
  }, [queue, updateTabs])

  const closeTab = useCallback(async (filePath: string) => {
    const project = generation.current
    try { await queue.flushPath(filePath) } catch { return }
    if (project !== generation.current) return
    const index = tabsRef.current.findIndex((item) => item.path === filePath)
    if (index < 0) return
    const next = tabsRef.current.filter((item) => item.path !== filePath)
    updateTabs(() => next)
    const fallback = next[Math.max(0, index - 1)]?.path ?? null
    setActivePath((current) => current === filePath ? fallback : current)
  }, [queue, updateTabs])

  return { tabs, activePath, setActivePath, loadPath, updateTabs, resetTabs,
    handleEditorChange, closeTab, saveStatus, flushAll: queue.flushAll }
}
