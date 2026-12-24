import { useCallback, useRef, useState } from 'react'
import type { ToastState } from '../components/Toast'

export type Notify = (message: string, type?: ToastState['type']) => void

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useNotifications() {
  const [toasts, setToasts] = useState<ToastState[]>([])
  const toastCounter = useRef(0)

  const notify = useCallback((message: string, type: ToastState['type'] = 'info') => {
    const id = ++toastCounter.current
    setToasts((items) => [...items, { id, type, message }].slice(-4))
    setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 4_500)
  }, [])

  const dismiss = (id: number) => setToasts((items) => items.filter((item) => item.id !== id))
  return { toasts, dismiss, notify }
}
