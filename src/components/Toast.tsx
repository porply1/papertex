import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

export interface ToastState {
  id: number
  type: 'success' | 'error' | 'info'
  message: string
}

export function Toasts({ items, onDismiss }: { items: ToastState[]; onDismiss: (id: number) => void }) {
  return (
    <div className="toasts" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`toast toast--${item.type}`}>
          {item.type === 'success' ? <CheckCircle2 size={18} /> : item.type === 'error' ? <AlertCircle size={18} /> : <Info size={18} />}
          <span>{item.message}</span>
          <button className="icon-button" onClick={() => onDismiss(item.id)} aria-label="关闭通知"><X size={15} /></button>
        </div>
      ))}
    </div>
  )
}
