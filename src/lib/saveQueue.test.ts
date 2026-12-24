import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaveQueue } from './saveQueue'

function setup() {
  const write = vi.fn(async (_path: string, _content: string) => {})
  const callbacks = { write, saved: vi.fn(), error: vi.fn(), status: vi.fn() }
  return { ...callbacks, ...createSaveQueue(callbacks) }
}

describe('save queue', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('saves the latest edit once, before a rename, without a delayed write to the old path', async () => {
    const queue = setup()
    queue.schedule('old.tex', 'a')
    queue.schedule('old.tex', 'ab')
    await queue.flushAll()
    await vi.runAllTimersAsync()
    expect(queue.write.mock.calls).toEqual([['old.tex', 'ab']])
    expect(queue.status).toHaveBeenLastCalledWith('saved')
  })

  it('serializes edits made while a write is in flight and shares simultaneous flushes', async () => {
    const queue = setup()
    let finish!: () => void
    queue.write.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve }))
    queue.schedule('main.tex', 'first')
    await vi.advanceTimersByTimeAsync(650)
    queue.schedule('main.tex', 'second')
    const done = Promise.all([queue.flushAll(), queue.flushPath('main.tex')])
    expect(queue.write).toHaveBeenCalledTimes(1)
    expect(queue.saved).not.toHaveBeenCalled()
    finish()
    await done
    expect(queue.write.mock.calls).toEqual([['main.tex', 'first'], ['main.tex', 'second']])
    expect(queue.saved).toHaveBeenCalledTimes(1)
  })

  it('preserves a failed edit for retry even when another tab saves successfully', async () => {
    const queue = setup()
    queue.write.mockRejectedValueOnce(new Error('disk full'))
    queue.schedule('a.tex', 'A')
    queue.schedule('b.tex', 'B')
    await vi.runAllTimersAsync()
    expect(queue.error).toHaveBeenCalledOnce()
    expect(queue.status).toHaveBeenLastCalledWith('error')
    await queue.flushAll()
    expect(queue.write.mock.calls).toEqual([['a.tex', 'A'], ['b.tex', 'B'], ['a.tex', 'A']])
    expect(queue.status).toHaveBeenLastCalledWith('saved')
  })

  it('blocks destructive operations on a failed manual save', async () => {
    const queue = setup()
    queue.write.mockRejectedValueOnce(new Error('read only'))
    queue.schedule('a.tex', 'pending')
    await expect(queue.flushAll()).rejects.toThrow('未能保存')
    expect(queue.saved).not.toHaveBeenCalled()
  })

  it('flushes edits made in other tabs before the first write completes', async () => {
    const queue = setup()
    queue.write.mockImplementationOnce(async () => { queue.schedule('b.tex', 'B') })
    queue.schedule('a.tex', 'A')
    await queue.flushAll()
    expect(queue.write.mock.calls).toEqual([['a.tex', 'A'], ['b.tex', 'B']])
    expect(queue.status).toHaveBeenLastCalledWith('saved')
  })

  it('blocks window close through debounce, a failed write, and retry', async () => {
    const queue = setup()
    expect(queue.hasPending()).toBe(false)
    queue.schedule('paper.tex', 'draft')
    expect(queue.hasPending()).toBe(true)
    queue.write.mockRejectedValueOnce(new Error('write failed'))
    await expect(queue.flushAll()).rejects.toThrow()
    expect(queue.hasPending()).toBe(true)
    const saved = queue.flushAll()
    expect(queue.hasPending()).toBe(true)
    await saved
    expect(queue.hasPending()).toBe(false)
  })

  it('drops inactive timers on teardown', async () => {
    const queue = setup()
    queue.schedule('a.tex', 'A')
    queue.dispose()
    await vi.runAllTimersAsync()
    expect(queue.write).not.toHaveBeenCalled()
  })
})
