import { useCallback, useEffect, useRef, useState } from 'react'
import { Compose } from './Compose'
import { addDays, daysBetween, dayTitle, longDate, today } from './day'
import { explain, loadDay, type Me, type Note } from './db'
import { InviteButton } from './Invite'
import { Room } from './Room'
import { Street } from './Street'
import { recall, remember } from './store'
import { Btn } from './ui'

export function Today({ uid, me, startDay, reloadMe, onRemind }: { uid: string; me: Me; startDay: string | null; reloadMe: () => Promise<void>; onRemind: () => void }) {
  const [now, setNow] = useState(today)
  const [day, setDay] = useState(startDay ?? now)
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [peek, setPeek] = useState(false)
  const [meh, setMeh] = useState(false)
  const [fresh, setFresh] = useState(false)
  const [askRemind, setAskRemind] = useState(() => !me.settings!.reminder_on && !recall('remind-asked'))
  const current = useRef(day)
  current.current = day

  const load = useCallback(async () => {
    try {
      const n = await loadDay(day)
      if (current.current === day) { setNotes(n); setError('') }
    } catch (e) { setError(explain(e)) }
  }, [day])
  useEffect(() => { setNotes(null); setEditing(false); setPeek(false); setMeh(false); setFresh(false); load() }, [load])

  // Beim Zurückkommen frisch laden. Nach 5 Uhr ist ein neuer Tag.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== 'visible') return
      const t = today()
      if (t !== now) { if (day === now) setDay(t); setNow(t) }
      load(); reloadMe()
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load, reloadMe, now, day])

  const people = new Map(me.members.map((p) => [p.id, p]))
  const by = (id: string) => (notes ?? []).filter((n) => n.user_id === id)
  const mine = by(uid)
  const others = me.members.filter((p) => p.id !== uid && by(p.id).length)
    .sort((a, b) => by(a.id)[0].created_at.localeCompare(by(b.id)[0].created_at))
  const isToday = day === now
  const canWrite = daysBetween(day, now) <= 7
  const writing = notes !== null && canWrite && (!mine.length || editing)
  const hidden = isToday && !mine.length && !peek && others.length > 0
  const inGroup = !!me.group

  const count = others.length === 1 ? `Bei ${others[0].name} brennt schon Licht.` : `${others.length} Fenster sind schon hell.`
  const goTo = (id: string) => document.getElementById(id === uid && writing ? 'write' : 'room-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <>
      <header className="sky">
        <div className="sky-top">
          <button type="button" className="step" aria-label="Einen Tag zurück" onClick={() => setDay(addDays(day, -1))}>‹</button>
          <div><h1>{dayTitle(day)}</h1><p>{longDate(day)}</p></div>
          <button type="button" className="step" aria-label="Einen Tag vor" disabled={isToday} onClick={() => setDay(addDays(day, 1))}>›</button>
        </div>
        <Street me={uid} onPick={goTo} residents={me.members.map((p) => ({ ...p, lit: by(p.id).length > 0, fresh: fresh && p.id === uid }))} />
      </header>

      <div className="page">
        {error && <div className="notice"><p>{error}</p><Btn look="soft" onClick={load}>Nochmal laden</Btn></div>}

        {writing && (
          <section id="write">
            <h2>{isToday ? 'Was war heute schön?' : `Was war ${dayTitle(day) === 'Gestern' ? 'gestern' : 'da'} schön?`}</h2>
            <Compose key={day + editing} uid={uid} day={day} mine={mine} inGroup={inGroup}
              onCancel={editing ? () => setEditing(false) : undefined}
              onSaved={async () => { const first = !mine.length; await load(); setEditing(false); setFresh(first); scrollTo({ top: 0, behavior: 'smooth' }) }} />
            {isToday && !mine.length && (meh
              ? <p className="aside">Dann reicht eine winzige Sache. Warm geduscht zählt, Käsebrot auch. Und wenn gar nichts kommt, ist morgen auch ein Abend.</p>
              : <button type="button" className="aside aside-btn" onClick={() => setMeh(true)}>Heute war eher nix</button>)}
          </section>
        )}

        {hidden && (
          <section className="teaser">
            <p><b>{count}</b> Schreib erst deins auf, dann liest du ihre. So denkst du an deinen Tag und vergleichst nicht.</p>
            <Btn look="text" onClick={() => setPeek(true)}>Heute nur lesen</Btn>
          </section>
        )}

        {mine.length > 0 && !editing && (
          <Room person={me.profile!} notes={mine} uid={uid} people={people} onChange={load} inGroup={inGroup}
            onEdit={canWrite ? () => setEditing(true) : undefined} />
        )}
        {askRemind && isToday && mine.length > 0 && !editing && (
          <div className="notice">
            <p>Soll dich good stuff abends erinnern? Die Uhrzeit bestimmst du.</p>
            <div className="row">
              <Btn onClick={() => { remember('remind-asked', '1'); onRemind() }}>Uhrzeit einstellen</Btn>
              <Btn look="text" onClick={() => { remember('remind-asked', '1'); setAskRemind(false) }}>Nein danke</Btn>
            </div>
          </div>
        )}
        {!hidden && others.map((p) => (
          <Room key={p.id} person={p} notes={by(p.id)} uid={uid} people={people} onChange={load} inGroup={inGroup} />
        ))}

        {notes && !canWrite && !mine.length && !others.length && <p className="quiet">An dem Abend hat niemand was aufgeschrieben. Auch okay.</p>}
        {me.group && me.members.length === 1 && mine.length > 0 && (
          <div className="notice"><p>Noch wohnst du allein in der Straße.</p><InviteButton group={me.group} /></div>
        )}
        {notes && isToday && mine.length > 0 && me.members.length > 1 && !others.length && (
          <p className="quiet">Du bist heute früh dran. Die anderen kommen noch.</p>
        )}
      </div>
    </>
  )
}
