import { AlertCircle, CheckCircle2, TriangleAlert } from 'lucide-react'
import type { CompileResult, Diagnostic } from '../types'
import { PdfPreview } from './PdfPreview'

interface PreviewPaneProps {
  result: CompileResult | null
  compiling: boolean
  view: 'pdf' | 'logs'
  onViewChange: (view: 'pdf' | 'logs') => void
  modifier: string
  onDiagnostic: (diagnostic: Diagnostic) => void
}

export function PreviewPane({ result, compiling, view, onViewChange, modifier, onDiagnostic }: PreviewPaneProps) {
  const errors = result?.diagnostics.filter((item) => item.severity === 'error').length ?? 0
  const warnings = result?.diagnostics.filter((item) => item.severity === 'warning').length ?? 0
  return (
    <section className="preview-pane">
      <div className="preview-tabs">
        <button className={view === 'pdf' ? 'active' : ''} onClick={() => onViewChange('pdf')}>PDF 预览</button>
        <button className={view === 'logs' ? 'active' : ''} onClick={() => onViewChange('logs')}>
          编译日志
          {(errors > 0 || warnings > 0) && <span className={errors ? 'badge badge--error' : 'badge'}>{errors || warnings}</span>}
        </button>
        <i />
        {result && !compiling && (
          <span className={`result-status ${result.success ? 'result-status--ok' : 'result-status--error'}`}>
            {result.success ? `${result.engine} · ${(result.durationMs / 1000).toFixed(1)} s` : '编译失败'}
          </span>
        )}
      </div>
      <div className="preview-content">
        {view === 'pdf' ? (
          <PdfPreview modifier={modifier} pdfBase64={result?.pdfBase64} compiling={compiling} />
        ) : (
          <div className="log-view">
            {!result ? (
              <div className="log-empty"><p>编译后在这里查看日志。</p></div>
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
