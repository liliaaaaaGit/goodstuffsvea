import { useEffect, useState } from 'react'
import { createGroup, createSettings, explain, joinGroup, peekGroup, saveProfile, type Me } from './db'
import { ProfileForm, type ProfileDraft } from './ProfileForm'
import { colors, figures } from './tags'
import { recall, remember } from './store'
import { Btn } from './ui'

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

export function Onboarding({ uid, me, onDone }: { uid: string; me: Me; onDone: () => Promise<void> }) {
  const ready = me.profile && me.settings
  return (
    <main className="onboard">
      {ready ? <GroupStep onDone={onDone} /> : <ProfileStep uid={uid} me={me} onDone={onDone} />}
    </main>
  )
}

function ProfileStep({ uid, me, onDone }: { uid: string; me: Me; onDone: () => Promise<void> }) {
  const [p, setP] = useState<ProfileDraft>(() => me.profile ?? { name: '', figure: pick(figures), color: pick(colors) })
  const [msg, setMsg] = useState('')
  return (
    <section className="sheet">
      <h1>Zieh ein</h1>
      <p className="lead">So sehen dich die anderen in eurer Straße.</p>
      <ProfileForm value={p} onChange={setP} />
      {msg && <p className="form-msg" role="alert">{msg}</p>}
      <Btn className="btn-wide" disabled={!p.name.trim()} onError={setMsg} onClick={async () => {
        await saveProfile(uid, { name: p.name.trim(), figure: p.figure, color: p.color }, !me.profile)
        if (!me.settings) await createSettings(uid, Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin')
        await onDone()
      }}>Einziehen</Btn>
    </section>
  )
}

export function GroupStep({ onDone }: { onDone: () => Promise<void> }) {
  const invite = recall('invite')
  const [code, setCode] = useState(invite ?? '')
  const [found, setFound] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(() => { if (invite) peekGroup(invite).then(setFound).catch((e) => setMsg(explain(e))) }, [invite])

  const join = async () => { await joinGroup(linkToCode(code)); remember('invite', null); await onDone() }
  return (
    <section className="sheet">
      {found ? (
        <>
          <h1>{found}</h1>
          <p className="lead">Du wurdest in diese Straße eingeladen. Was du teilst, sehen nur die Leute hier.</p>
          {msg && <p className="form-msg" role="alert">{msg}</p>}
          <Btn className="btn-wide" onClick={join} onError={setMsg}>Beitreten</Btn>
          <Btn look="text" className="btn-wide" onClick={() => { remember('invite', null); setFound(null); setCode('') }}>Andere Gruppe</Btn>
        </>
      ) : (
        <>
          <h1>Deine Leute</h1>
          <p className="lead">Alleine zieht das kaum jemand durch. Starte eine Straße und hol deine Leute dazu.</p>
          {msg && <p className="form-msg" role="alert">{msg}</p>}
          <label>Name der Gruppe<input value={name} maxLength={40} placeholder="Mädelsgruppe" onChange={(e) => setName(e.target.value)} /></label>
          <Btn className="btn-wide" disabled={!name.trim()} onError={setMsg} onClick={async () => { await createGroup(name.trim()); await onDone() }}>Gruppe starten</Btn>
          <div className="or">oder</div>
          <label>Einladungslink oder Code<input value={code} autoCapitalize="characters" autoCorrect="off" onChange={(e) => setCode(e.target.value)} /></label>
          <Btn look="soft" className="btn-wide" disabled={!code.trim()} onClick={join} onError={setMsg}>Beitreten</Btn>
          <Btn look="text" className="btn-wide" onClick={async () => { remember('solo', '1'); await onDone() }}>Erstmal nur für mich</Btn>
        </>
      )}
    </section>
  )
}

export const linkToCode = (s: string) => s.match(/[?&]g=([0-9A-Za-z]+)/)?.[1] ?? s.trim()
export const inviteLink = (code: string) => `${location.origin}/?g=${code}`
