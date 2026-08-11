import { AlertCircle, CheckCircle2, CircleStop, Download, FileOutput, Play, ScrollText, TriangleAlert } from 'lucide-react'
import type { CompileResult, Diagnostic } from '../types'
import { PdfPreview } from './PdfPreview'

interface PreviewPaneProps {
  result: CompileResult | null
  compiling: boolean
  view: 'pdf' | 'logs'
  onViewChange: (view: 'pdf' | 'logs') => void
  onCompile: () => void
  onStop: () => void
  onSavePdf: () => void
  onDiagnostic: (diagnostic: Diagnostic) => void
}

export function PreviewPane({ result, compiling, view, onViewChange, onCompile, onStop, onSavePdf, onDiagnostic }: PreviewPaneProps) {
  const errors = result?.diagnostics.filter((item) => item.severity === 'error').length ?? 0
  const warnings = result?.diagnostics.filter((item) => item.severity === 'warning').length ?? 0
  return (
    <section className="preview-pane">
      <div className="preview-tabs">
        <button className={view === 'pdf' ? 'active' : ''} onClick={() => onViewChange('pdf')}><FileOutput size={15} /> PDF</button>
        <button className={view === 'logs' ? 'active' : ''} onClick={() => onViewChange('logs')}>
          <ScrollText size={15} /> 日志
          {(errors > 0 || warnings > 0) && <span className={errors ? 'badge badge--error' : 'badge'}>{errors || warnings}</span>}
        </button>
        <i />
        {result?.success && <button className="preview-action" onClick={onSavePdf} title="导出 PDF"><Download size={15} /></button>}
        {compiling ? (
          <button className="preview-action preview-action--stop" onClick={onStop}><CircleStop size={15} /> 停止</button>
        ) : (
          <button className="preview-action preview-action--compile" onClick={onCompile}><Play size={14} fill="currentColor" /> 编译</button>
        )}
      </div>
      <div className="preview-content">
        {view === 'pdf' ? (
          <PdfPreview pdfBase64={result?.pdfBase64} compiling={compiling} />
        ) : (
          <div className="log-view">
            {!result ? (
              <div className="log-empty"><ScrollText size={32} /><h3>还没有编译日志</h3><p>首次编译后，错误、警告和完整日志会显示在这里。</p></div>
            ) : (
              <>
                <div className={`compile-summary ${result.success ? 'compile-summary--success' : 'compile-summary--error'}`}>
                  {result.success ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                  <div><strong>{result.message ?? (result.success ? '编译成功' : '编译失败')}</strong><span>{result.engine ?? '未选择编译器'} · {(result.durationMs / 1000).toFixed(1)} 秒</span></div>
                </div>
                {result.diagnostics.length > 0 && (
                  <div className="diagnostic-list">
                    <h4>问题 <span>{result.diagnostics.length}</span></h4>
                    {result.diagnostics.map((item, index) => (
                      <button key={`${item.message}-${index}`} className={`diagnostic diagnostic--${item.severity}`} onClick={() => onDiagnostic(item)}>
                        {item.severity === 'error' ? <AlertCircle size={16} /> : <TriangleAlert size={16} />}
                        <span><strong>{item.message}</strong><small>{item.file ?? '主文档'}{item.line ? `:${item.line}` : ''}</small></span>
                      </button>
                    ))}
                  </div>
                )}
                <details className="raw-log" open={!result.success && result.diagnostics.length === 0}>
                  <summary>完整编译日志</summary>
                  <pre>{result.log}</pre>
                </details>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
