import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { Auth } from './Auth'
import { db, explain, loadMe, saveSettings, type Me } from './db'
import { MePage } from './MePage'
import { Onboarding } from './Onboarding'
import { enablePush } from './push'
import { Review } from './Review'
import { recall, takeInvite } from './store'
import { Today } from './Today'
import { Btn, Toasts } from './ui'

type Tab = 'today' | 'review' | 'me'
const firstInvite = takeInvite()

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return (
    <>
      {session === undefined ? <div className="splash" /> : session ? <Home key={session.user.id} uid={session.user.id} /> : <Auth invite={firstInvite} />}
      <Toasts />
    </>
  )
}

function Home({ uid }: { uid: string }) {
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('today')
  const [day, setDay] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try { setMe(await loadMe(uid)); setError('') } catch (e) { setError(explain(e)) }
  }, [uid])
  useEffect(() => { reload() }, [reload])

  // Wer verreist, will um 21:30 Ortszeit erinnert werden.
  const tz = me?.settings?.timezone
  const remind = me?.settings?.reminder_on
  useEffect(() => {
    if (!tz) return
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (here && here !== tz) saveSettings(uid, { timezone: here }).catch(() => {})
    if (remind) enablePush(false).catch(() => {})
  }, [uid, tz, remind])

  if (!me) return (
    <div className="splash">{error && <div className="notice"><p>{error}</p><Btn look="soft" onClick={reload}>Nochmal laden</Btn></div>}</div>
  )
  if (!me.profile || !me.settings || (!me.group && !recall('solo')))
    return <Onboarding uid={uid} me={me} onDone={reload} />

  const go = (t: Tab) => { setTab(t); setDay(null); scrollTo(0, 0) }
  return (
    <>
      <main>
        {tab === 'today' && <Today uid={uid} me={me} startDay={day} reloadMe={reload} onRemind={() => go('me')} />}
        {tab === 'review' && <Review uid={uid} me={me} onDay={(d) => { setDay(d); setTab('today'); scrollTo(0, 0) }} />}
        {tab === 'me' && <MePage uid={uid} me={me} reload={reload} />}
      </main>
      <nav className="tabs" aria-label="Bereiche">
        {([['today', 'Straße', <path key="p" d="M4 11 12 4l8 7v9H4zM10 20v-5h4v5" />],
           ['review', 'Rückblick', <path key="p" d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />],
           ['me', 'Du', <path key="p" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20.5c1-4 4-6 8-6s7 2 8 6" />]] as const).map(([t, text, icon]) => (
          <button type="button" key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>
            <svg viewBox="0 0 24 24" aria-hidden>{icon}</svg>{text}
          </button>
        ))}
      </nav>
    </>
  )
}
