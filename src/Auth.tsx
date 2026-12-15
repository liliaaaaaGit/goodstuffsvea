import { useEffect, useState } from 'react'
import { db, explain, peekGroup } from './db'
import { Street, type Resident } from './Street'

const demo: Resident[] = [
  { id: '1', name: '', figure: '🐷', color: 'rose', lit: true },
  { id: '2', name: '', figure: '🐒', color: 'mint', lit: true },
  { id: '3', name: '', figure: '🐶', color: 'butter', lit: false },
  { id: '4', name: '', figure: '🦊', color: 'sky', lit: true },
]

export function Auth({ invite }: { invite: string | null }) {
  const [mode, setMode] = useState<'up' | 'in'>(invite ? 'up' : 'in')
  const [group, setGroup] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (invite) peekGroup(invite).then(setGroup).catch(() => {}) }, [invite])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setMsg('')
    if (mode === 'up' && pw.length < 8) return setMsg('Das Passwort braucht mindestens 8 Zeichen.')
    setBusy(true)
    try {
      const creds = { email: email.trim(), password: pw }
      const { data, error } = mode === 'up'
        ? await db.auth.signUp({ ...creds, options: { emailRedirectTo: location.origin } })
        : await db.auth.signInWithPassword(creds)
      if (error) setMsg(explain(error))
      else if (!data.session) setMsg('Fast fertig: Tippe auf den Link in der E-Mail, die gerade kommt.')
    } catch (err) { setMsg(explain(err)) } finally { setBusy(false) }
  }

  return (
    <main className="auth">
      <header className="sky sky-tall">
        <h1 className="logo">good stuff</h1>
        <Street residents={demo} />
      </header>
      <section className="sheet">
        <h2>{group ? `Du bist eingeladen: ${group}` : 'Jeden Abend drei gute Sachen'}</h2>
        <p className="lead">Schreib auf, was heute schön war, und lies, was deine Leute gefreut hat. Wer geschrieben hat, hat Licht an.</p>
        <form onSubmit={submit}>
          <label>E-Mail<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Passwort<input type="password" required value={pw} onChange={(e) => setPw(e.target.value)}
            autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /></label>
          {msg && <p className="form-msg" role="alert">{msg}</p>}
          <button className="btn btn-light btn-wide" disabled={busy}>{mode === 'up' ? 'Konto anlegen' : 'Anmelden'}</button>
        </form>
        <button type="button" className="btn btn-text btn-wide" onClick={() => { setMode(mode === 'up' ? 'in' : 'up'); setMsg('') }}>
          {mode === 'up' ? 'Ich hab schon ein Konto' : 'Ich bin neu hier'}
        </button>
      </section>
    </main>
  )
}
