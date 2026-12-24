import { useCallback, useRef, useState } from 'react'
import type { CompileEngine, CompileResult, CompilerInfo } from '../types'
import { errorMessage, type Notify } from './useNotifications'

export function useCompilation(rootDocument: string, flushAll: () => Promise<void>, notify: Notify) {
  const [compilers, setCompilers] = useState<CompilerInfo[]>([])
  const [engine, setEngine] = useState<CompileEngine>('auto')
  const [result, setResult] = useState<CompileResult | null>(null)
  const [compiling, setCompiling] = useState(false)
  const [previewView, setPreviewView] = useState<'pdf' | 'logs'>('pdf')
  const [compilerDialogOpen, setCompilerDialogOpen] = useState(false)
  const [checkingCompilers, setCheckingCompilers] = useState(false)
  const generation = useRef(0)
  const busy = useRef(false)

  const resetCompilation = useCallback(() => {
    generation.current++
    setResult(null)
    setPreviewView('pdf')
  }, [])

  const compile = useCallback(async () => {
    if (!rootDocument || busy.current) return
    const project = generation.current
    busy.current = true
    setCompiling(true)
    try {
      await flushAll()
      if (project !== generation.current) return
      const next = await window.papertex.compile({ path: rootDocument, engine })
      if (project !== generation.current) return
      setResult(next)
      setPreviewView(next.success ? 'pdf' : 'logs')
      notify(next.message ?? (next.success ? '编译成功' : '编译失败'), next.success ? 'success' : 'error')
      if (!next.success && !compilers.some((item) => item.available)) setCompilerDialogOpen(true)
    } catch (error) {
      if (project !== generation.current) return
      notify(`编译失败：${errorMessage(error)}`, 'error')
      setPreviewView('logs')
    } finally {
      busy.current = false
      setCompiling(false)
    }
  }, [compilers, engine, flushAll, notify, rootDocument])

  const stopCompile = useCallback(async () => {
    await window.papertex.stopCompile()
  }, [])

  const savePdf = useCallback(async () => {
    try {
      const saved = await window.papertex.savePdf()
      if (saved) notify('PDF 已导出', 'success')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }, [notify])

  const redetectCompilers = useCallback(async () => {
    setCheckingCompilers(true)
    try {
      const next = await window.papertex.detectCompilers()
      setCompilers(next)
      notify(next.some((item) => item.available) ? '编译器检测完成' : '仍未检测到编译器', next.some((item) => item.available) ? 'success' : 'info')
    } catch (error) {
      notify(`检测失败：${errorMessage(error)}`, 'error')
    } finally {
      setCheckingCompilers(false)
    }
  }, [notify])

  return { compilers, setCompilers, engine, setEngine, compiling, result,
    compilerDialogOpen, setCompilerDialogOpen, checkingCompilers, redetectCompilers,
    previewView, setPreviewView, compile, stopCompile, savePdf, resetCompilation }
}
