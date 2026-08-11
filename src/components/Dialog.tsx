import { AlertTriangle, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface InputDialogProps {
  open: boolean
  title: string
  description?: string
  label: string
  initialValue?: string
  confirmLabel?: string
  onCancel: () => void
  onConfirm: (value: string) => void
}

export function InputDialog({
  open,
  title,
  description,
  label,
  initialValue = '',
  confirmLabel = '确定',
  onCancel,
  onConfirm,
}: InputDialogProps) {
  const [value, setValue] = useState(initialValue)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setValue(initialValue)
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
  }, [initialValue, open])

  if (!open) return null
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <form
        className="dialog"
        onSubmit={(event) => {
          event.preventDefault()
          if (value.trim()) onConfirm(value.trim())
        }}
      >
        <button type="button" className="dialog__close icon-button" onClick={onCancel} aria-label="关闭"><X size={17} /></button>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
        <label>
          <span>{label}</span>
          <input ref={inputRef} value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <div className="dialog__actions">
          <button type="button" className="button button--ghost" onClick={onCancel}>取消</button>
          <button type="submit" className="button button--primary" disabled={!value.trim()}>{confirmLabel}</button>
        </div>
      </form>
    </div>
  )
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  danger?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDialog({ open, title, description, confirmLabel = '确定', danger, onCancel, onConfirm }: ConfirmDialogProps) {
  if (!open) return null
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <div className="dialog dialog--confirm" role="alertdialog" aria-modal="true">
        <span className="dialog__warning"><AlertTriangle size={22} /></span>
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
          <div className="dialog__actions">
            <button type="button" className="button button--ghost" onClick={onCancel}>取消</button>
            <button type="button" className={`button ${danger ? 'button--danger' : 'button--primary'}`} onClick={onConfirm}>{confirmLabel}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
