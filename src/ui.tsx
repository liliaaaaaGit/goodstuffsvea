import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { explain } from './db'

type BtnProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'onError'> & {
  onClick?: () => unknown; look?: 'light' | 'soft' | 'text' | 'danger'; onError?: (msg: string) => void
}
/** Sperrt sich selbst, solange die Aktion läuft. */
export function Btn({ onClick, look = 'light', onError, children, disabled, className = '', ...rest }: BtnProps) {
  const [busy, setBusy] = useState(false)
  return (
    <button type="button" className={`btn btn-${look} ${className}`} disabled={disabled || busy} aria-busy={busy}
      onClick={async () => {
        if (!onClick) return
        setBusy(true)
        try { await onClick() } catch (e) { onError ? onError(explain(e)) : alertLater(explain(e)) } finally { setBusy(false) }
      }} {...rest}>
      {children}
    </button>
  )
}

let show: ((m: string) => void) | null = null
const alertLater = (m: string) => show?.(m)
export const toast = (m: string) => show?.(m)
export function Toasts() {
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null)
  show = (text) => {
    const n = Date.now()
    setMsg({ text, n })
    setTimeout(() => setMsg((m) => (m?.n === n ? null : m)), 4500)
  }
  return <div className="toast" role="status" aria-live="polite">{msg && <p key={msg.n}>{msg.text}</p>}</div>
}

export function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => onChange(!on)}>
      <span className="switch-text"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <span className="switch-track" aria-hidden><i /></span>
    </button>
  )
}

export function Segments<T extends string>({ value, options, onChange, label }: {
  value: T; options: [T, string][]; onChange: (v: T) => void; label: string
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

/** Zweimal tippen statt Systemdialog. */
export function Confirm({ label, question, action, onConfirm }: {
  label: string; question: string; action: string; onConfirm: () => unknown
}) {
  const [open, setOpen] = useState(false)
  if (!open) return <Btn look="text" onClick={() => setOpen(true)}>{label}</Btn>
  return (
    <div className="confirm">
      <p>{question}</p>
      <div className="row">
        <Btn look="danger" onClick={onConfirm}>{action}</Btn>
        <Btn look="text" onClick={() => setOpen(false)}>Doch nicht</Btn>
      </div>
    </div>
  )
}
