export type SaveStatus = 'saved' | 'saving' | 'error'

interface PendingSave {
  content: string
  timer?: ReturnType<typeof setTimeout>
  writing?: Promise<void>
  failed?: boolean
}

interface SaveCallbacks {
  write: (path: string, content: string) => Promise<void>
  saved: (path: string) => void
  error: (path: string, error: unknown) => void
  status: (status: SaveStatus) => void
}

// Each path has at most one write in flight. A newer edit replaces the
// queued content, but never cancels a write already sent to the main process.
export function createSaveQueue(callbacks: SaveCallbacks, delay = 650) {
  const pending = new Map<string, PendingSave>()

  function updateStatus() {
    const failed = [...pending.values()].some((entry) => entry.failed)
    callbacks.status(failed ? 'error' : pending.size ? 'saving' : 'saved')
  }

  function schedule(path: string, content: string) {
    const previous = pending.get(path)
    clearTimeout(previous?.timer)
    const entry: PendingSave = { content, writing: previous?.writing }
    pending.set(path, entry)
    entry.timer = setTimeout(() => {
      // Background failures are surfaced by callbacks.error. Keep the edit
      // for the next manual save instead of rejecting an unobserved promise.
      void flushPath(path).catch(() => undefined)
    }, delay)
    updateStatus()
  }

  async function flushPath(path: string): Promise<void> {
    while (pending.has(path)) {
      const entry = pending.get(path)!
      clearTimeout(entry.timer)
      if (entry.writing) {
        const running = entry.writing
        try { await running } catch (error) {
          if (pending.get(path) === entry && entry.failed) throw error
        }
        continue
      }

      entry.failed = false
      updateStatus()
      const operation = Promise.resolve().then(() => callbacks.write(path, entry.content))
      entry.writing = operation
      try {
        await operation
        if (pending.get(path) === entry) {
          pending.delete(path)
          callbacks.saved(path)
        }
      } catch (error) {
        if (pending.get(path) === entry) {
          entry.failed = true
          callbacks.error(path, error)
          throw error
        }
      } finally {
        const current = pending.get(path)
        if (current?.writing === operation) current.writing = undefined
        updateStatus()
      }
    }
  }

  async function flushAll() {
    // Another tab can be edited while an IPC write is still in flight.
    while (pending.size) {
      const results = await Promise.allSettled([...pending.keys()].map(flushPath))
      if (results.some((result) => result.status === 'rejected')) throw new Error('有文件未能保存')
    }
  }

  function dispose() {
    for (const entry of pending.values()) clearTimeout(entry.timer)
    pending.clear()
  }

  return { schedule, flushPath, flushAll, dispose, hasPending: () => pending.size > 0 }
}
