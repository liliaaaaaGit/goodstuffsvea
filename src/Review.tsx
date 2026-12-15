import { useEffect, useMemo, useState } from 'react'
import { addDays, dayNumber, isoWeekday, listDays, longDate, shortDate, spanOf, spanTitle, today, weekdayLetter, type Span } from './day'
import { explain, loadOld, loadSpan, type Me, type Note } from './db'
import { tagOf, type Kind } from './tags'
import { Btn, Segments } from './ui'

export function Review({ uid, me, onDay }: { uid: string; me: Me; onDay: (day: string) => void }) {
  const [span, setSpan] = useState<Span>('week')
  const [scope, setScope] = useState<'me' | 'all'>('me')
  const [anchor, setAnchor] = useState(today)
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [error, setError] = useState('')
  const { from, to } = spanOf(anchor, span)
  useEffect(() => {
    let live = true
    setNotes(null)
    loadSpan(from, to).then((n) => { if (live) { setNotes(n); setError('') } }).catch((e) => live && setError(explain(e)))
    return () => { live = false }
  }, [from, to])

  const mine = (notes ?? []).filter((n) => n.user_id === uid)
  const shown = scope === 'me' ? mine : (notes ?? []).filter((n) => n.shared || n.user_id === uid)
  const good = shown.filter((n) => n.kind === 'good')
  const grow = mine.filter((n) => n.kind === 'grow')
  const days = listDays(from, to)
  const lit = new Set(shown.map((n) => n.day))
  const names = new Map(me.members.map((p) => [p.id, p]))
  const alone = me.members.length < 2

  return (
    <div className="page review">
      <h1>Rückblick</h1>
      <div className="review-controls">
        <Segments label="Zeitraum" value={span} onChange={setSpan} options={[['week', 'Woche'], ['month', 'Monat']]} />
        {!alone && <Segments label="Wessen Momente" value={scope} onChange={setScope} options={[['me', 'Ich'], ['all', 'Alle']]} />}
      </div>
      <div className="span-nav">
        <button type="button" className="step" aria-label="Früher" onClick={() => setAnchor(addDays(from, -1))}>‹</button>
        <h2>{spanTitle(anchor, span)}</h2>
        <button type="button" className="step" aria-label="Später" disabled={to >= today()} onClick={() => setAnchor(addDays(to, 1))}>›</button>
      </div>
      {error && <div className="notice"><p>{error}</p></div>}

      <div className={`panes panes-${span}`}>
        {span === 'month' && Array.from({ length: isoWeekday(from) - 1 }, (_, i) => <span key={i} />)}
        {days.map((d) => (
          <button type="button" key={d} disabled={d > today()} className={lit.has(d) ? 'lit' : ''} onClick={() => onDay(d)}
            aria-label={`${longDate(d)}${lit.has(d) ? ', Licht an' : ''}`}>
            {span === 'week' ? weekdayLetter(d) : dayNumber(d)}
          </button>
        ))}
      </div>

      {notes && (
        <>
          <section>
            <h2>{scope === 'me' ? 'Was dich gefreut hat' : 'Was euch gefreut hat'}</h2>
            {good.length
              ? <Themes kind="good" notes={good} names={scope === 'all' ? names : undefined} uid={uid} />
              : <p className="quiet">Hier ist noch nichts. Sobald du abends was aufschreibst, siehst du hier, was sich wiederholt.</p>}
          </section>
          {scope === 'me' && grow.length > 0 && (
            <section>
              <h2>Fürs nächste Mal</h2>
              <Themes kind="grow" notes={grow} uid={uid} />
            </section>
          )}
        </>
      )}
      <Memory uid={uid} />
    </div>
  )
}

/** Ein Kästchen pro Moment, das häufigste Thema zuerst. */
function Themes({ kind, notes, names, uid }: { kind: Kind; notes: Note[]; uid: string; names?: Me['members'] extends (infer P)[] ? Map<string, P> : never }) {
  const [open, setOpen] = useState<string | null>(null)
  const groups = useMemo(() => {
    const m = new Map<string, Note[]>()
    for (const n of notes) { const id = tagOf(kind, n.tag).id; m.set(id, [...(m.get(id) ?? []), n]) }
    return [...m].sort((a, b) => b[1].length - a[1].length)
  }, [notes, kind])
  const [topId, top] = groups[0]
  const label = tagOf(kind, topId).label
  const clear = top.length >= 3 && topId !== 'einfachso' && topId !== 'sonstiges' && top.length > (groups[1]?.[1].length ?? 0)
  return (
    <>
      {clear && (
        <p className="insight">{kind === 'good'
          ? <><b>{label}</b> kam am häufigsten vor, {top.length}-mal. Plan dir davon bewusst wieder was ein.</>
          : <><b>{label}</b> taucht {top.length}-mal auf. Kein Drama, aber ein Muster. Such dir eine einzige kleine Sache, die du daran änderst.</>}</p>
      )}
      <ul className="themes">
        {groups.map(([id, list]) => {
          const t = tagOf(kind, id)
          return (
            <li key={id}>
              <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                <span className="theme-name"><span aria-hidden>{t.icon}</span>{t.label}</span>
                <span className="theme-count">{list.length}</span>
                <span className="theme-marks" aria-hidden>{list.map((n) => <i key={n.id} data-color={t.color} />)}</span>
              </button>
              {open === id && (
                <ul className="theme-notes">{list.map((n) => (
                  <li key={n.id}><small>{shortDate(n.day)}{names && `, ${n.user_id === uid ? 'du' : names.get(n.user_id)?.name ?? ''}`}</small>
                    {n.text}{n.detail && <em>{kind === 'good' ? 'Weil: ' : 'Plan: '}{n.detail}</em>}</li>))}</ul>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Memory({ uid }: { uid: string }) {
  const [old, setOld] = useState<Note[]>([])
  const [i, setI] = useState(0)
  useEffect(() => {
    loadOld(uid, addDays(today(), -6)).then((n) => setOld(n.sort(() => Math.random() - 0.5))).catch(() => {})
  }, [uid])
  if (!old.length) return null
  const n = old[i % old.length]
  return (
    <section className="memory">
      <h2>Weißt du noch?</h2>
      <blockquote><p>{n.text}</p><footer>{longDate(n.day)}</footer></blockquote>
      {old.length > 1 && <Btn look="soft" onClick={() => setI(i + 1)}>Noch einer</Btn>}
    </section>
  )
}
