import { ChevronLeft, ChevronRight, FileOutput, Maximize, LoaderCircle, Minus, Plus } from 'lucide-react'
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { useEffect, useMemo, useRef, useState } from 'react'

GlobalWorkerOptions.workerSrc = pdfWorker

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function PdfPage({ page, scale, pageNumber }: { page: PDFPageProxy; scale: number; pageNumber: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const viewport = page.getViewport({ scale })
    const outputScale = Math.min(window.devicePixelRatio || 1, 2)
    const context = canvas.getContext('2d')
    if (!context) return
    canvas.width = Math.floor(viewport.width * outputScale)
    canvas.height = Math.floor(viewport.height * outputScale)
    canvas.style.width = `${Math.floor(viewport.width)}px`
    canvas.style.height = `${Math.floor(viewport.height)}px`
    const renderTask = page.render({
      canvas,
      canvasContext: context,
      viewport,
      transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
    })
    void renderTask.promise.catch((reason: unknown) => {
      if (!(reason instanceof Error && reason.name === 'RenderingCancelledException')) console.error(reason)
    })
    return () => renderTask.cancel()
  }, [page, scale])

  return (
    <article className="pdf-page" data-page={pageNumber}>
      <canvas ref={canvasRef} aria-label={`PDF 第 ${pageNumber} 页`} />
      <span className="pdf-page__number">{pageNumber}</span>
    </article>
  )
}

interface PdfPreviewProps {
  modifier: string
  pdfBase64?: string
  compiling: boolean
}

export function PdfPreview({ pdfBase64, compiling, modifier }: PdfPreviewProps) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null)
  const [pages, setPages] = useState<PDFPageProxy[]>([])
  const [manualZoom, setManualZoom] = useState<number | null>(null)
  const [availableWidth, setAvailableWidth] = useState(0)
  const maxWidth = useMemo(() => pages.reduce(
    (width, page) => Math.max(width, page.getViewport({ scale: 1 }).width), 0,
  ), [pages])
  const fitted = availableWidth && maxWidth ? Math.min(2.2, availableWidth / maxWidth) : 1
  const zoom = manualZoom ?? fitted
  const [error, setError] = useState<string | null>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    let disposed = false
    setError(null)
    if (!pdfBase64) {
      setDocument(null)
      setPages([])
      return
    }
    const task = getDocument({ data: decodeBase64(pdfBase64) })
    task.promise
      .then(async (pdf) => {
        if (disposed) return
        setDocument(pdf)
        const loaded = await Promise.all(Array.from({ length: pdf.numPages }, (_, index) => pdf.getPage(index + 1)))
        if (!disposed) setPages(loaded)
      })
      .catch((reason: unknown) => !disposed && setError(reason instanceof Error ? reason.message : String(reason)))
    return () => {
      disposed = true
      void task.destroy()
    }
  }, [pdfBase64])

  useEffect(() => {
    const container = scrollerRef.current
    if (!container) return
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width))
    observer.observe(container)
    return () => observer.disconnect()
  }, [pdfBase64, error])

  const scrollToPage = (pageNumber: number) => {
    const next = Math.min(Math.max(1, pageNumber), document?.numPages ?? 1)
    const target = scrollerRef.current?.querySelector(`[data-page="${next}"]`)
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setCurrentPage(next)
  }

  if (!pdfBase64) {
    return (
      <div className="pdf-empty">
        {compiling ? <><LoaderCircle className="spin" size={18} /><p>编译中…</p></> : (
          <p>按 <kbd>{modifier}</kbd> + <kbd>Enter</kbd> 编译并预览</p>
        )}
      </div>
    )
  }

  if (error) return <div className="pdf-empty pdf-empty--error"><FileOutput size={38} /><h3>PDF 加载失败</h3><p>{error}</p></div>

  return (
    <div className="pdf-viewer">
      <div className="pdf-toolbar">
        <button className="icon-button" onClick={() => scrollToPage(currentPage - 1)} disabled={currentPage <= 1} title="上一页"><ChevronLeft size={16} /></button>
        <span><input value={currentPage} onChange={(event) => scrollToPage(Number(event.target.value) || 1)} aria-label="当前页" /> / {document?.numPages ?? '—'}</span>
        <button className="icon-button" onClick={() => scrollToPage(currentPage + 1)} disabled={currentPage >= (document?.numPages ?? 1)} title="下一页"><ChevronRight size={16} /></button>
        <i />
        <button className="icon-button" onClick={() => setManualZoom(Math.max(0.2, zoom - 0.1))} title="缩小"><Minus size={15} /></button>
        <span className="pdf-toolbar__zoom">{Math.round(zoom * 100)}%</span>
        <button className="icon-button" onClick={() => setManualZoom(Math.min(2.2, zoom + 0.1))} title="放大"><Plus size={15} /></button>
        <button className="icon-button" onClick={() => setManualZoom(null)} aria-pressed={manualZoom === null} title="适应宽度"><Maximize size={15} /></button>
      </div>
      <div
        className="pdf-scroller"
        ref={scrollerRef}
        onScroll={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          const pageElements = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('.pdf-page'))
          let closest = 1
          let distance = Number.POSITIVE_INFINITY
          for (const element of pageElements) {
            const delta = Math.abs(element.getBoundingClientRect().top - bounds.top - 16)
            if (delta < distance) { distance = delta; closest = Number(element.dataset.page) }
          }
          setCurrentPage(closest)
        }}
      >
        {pages.length ? pages.map((page, index) => <PdfPage key={index} page={page} scale={zoom} pageNumber={index + 1} />) : (
          <div className="pdf-loading"><LoaderCircle className="spin" size={28} /> 正在渲染 PDF…</div>
        )}
      </div>
    </div>
  )
}
