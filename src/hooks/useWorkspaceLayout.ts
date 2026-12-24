import { useCallback, useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react'

type Theme = 'light' | 'dark'

export function useWorkspaceLayout() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('papertex-theme') === 'dark' ? 'dark' : 'light'))
  const [leftWidth, setLeftWidth] = useState(() => Number(localStorage.getItem('papertex-left-width')) || 244)
  const [rightWidth, setRightWidth] = useState(() => Number(localStorage.getItem('papertex-right-width')) || 520)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('papertex-theme', theme)
  }, [theme])

  const startResize = useCallback((side: 'left' | 'right', event: ReactPointerEvent) => {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = side === 'left' ? leftWidth : rightWidth
    let finalWidth = startWidth
    document.body.classList.add('is-resizing')
    const move = (pointerEvent: PointerEvent) => {
      const delta = pointerEvent.clientX - startX
      const next = side === 'left'
        ? Math.min(390, Math.max(190, startWidth + delta))
        : Math.min(820, Math.max(330, startWidth - delta))
      finalWidth = next
      if (side === 'left') setLeftWidth(next)
      else setRightWidth(next)
    }
    const up = () => {
      document.body.classList.remove('is-resizing')
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', up)
      localStorage.setItem(side === 'left' ? 'papertex-left-width' : 'papertex-right-width', String(finalWidth))
    }
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerup', up)
    document.addEventListener('pointercancel', up)
  }, [leftWidth, rightWidth])

  return { theme, setTheme, leftWidth, rightWidth, startResize }
}
