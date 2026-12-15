import { useState } from 'react'
import { comment, deleteComment, explain, react, type Note, type Profile, type ReactionKind } from './db'
import { tagOf } from './tags'
import { Btn, toast } from './ui'

const reactions: Record<ReactionKind, { button: string; said: string }> = {
  joy: { button: 'Freu mich mit', said: 'freut sich mit' },
  laugh: { button: 'Haha', said: 'lacht' },
  more: { button: 'Erzähl mehr', said: 'will mehr hören' },
  same: { button: 'Kenn ich', said: 'kennt das' },
  hug: { button: 'Drück dich', said: 'drückt dich' },
}
const choices = { good: ['joy', 'laugh', 'more'], grow: ['same', 'hug'] } as const

/** Alles, was eine Person an einem Tag aufgeschrieben hat. */
export function Room({ person, notes, uid, people, onChange, onEdit, inGroup }: {
  person: Profile; notes: Note[]; uid: string; people: Map<string, Profile>; inGroup: boolean
  onChange: () => Promise<void>; onEdit?: () => void
}) {
  const own = person.id === uid
  return (
    <section className="room" data-color={person.color} id={'room-' + person.id}>
      <header>
        <h2><span aria-hidden>{person.figure}</span>{own ? 'Du' : person.name}</h2>
        {onEdit && <Btn look="text" onClick={onEdit}>Bearbeiten</Btn>}
      </header>
      {notes.map((n) => <Moment key={n.id} n={n} uid={uid} own={own} people={people} onChange={onChange} inGroup={inGroup} />)}
    </section>
  )
}

function Moment({ n, uid, own, people, onChange, inGroup }: {
  n: Note; uid: string; own: boolean; people: Map<string, Profile>; onChange: () => Promise<void>; inGroup: boolean
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const mine = n.reactions.find((r) => r.user_id === uid)?.kind
  const comments = [...n.comments].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const who = (id: string) => (id === uid ? 'Du' : people.get(id)?.name ?? 'Jemand von früher')

  async function send() {
    if (!text.trim()) return
    await comment(uid, n.id, text.trim())
    setText(''); setOpen(false)
    await onChange()
  }
  async function toggle(kind: ReactionKind) {
    await react(uid, n.id, mine === kind ? null : kind)
    if (mine !== kind && kind !== 'more') setOpen(false)
    await onChange()
  }
  return (
    <article className={`moment moment-${n.kind}`}>
      <span className="moment-icon" aria-hidden>{tagOf(n.kind, n.tag).icon}</span>
      <div className="moment-body">
        {n.kind === 'grow' && <p className="moment-kind">Fürs nächste Mal</p>}
        <p className="moment-text">{n.text}</p>
        {n.detail && <p className="moment-detail">{n.kind === 'good' ? 'Weil: ' : 'Plan: '}{n.detail}</p>}
        {own && inGroup && !n.shared && <p className="moment-private">Siehst nur du</p>}
        {n.reactions.length > 0 && (
          <p className="reacted">{n.reactions.map((r) => (
            <span key={r.user_id}><i aria-hidden>{people.get(r.user_id)?.figure ?? '👤'}</i>
              {r.user_id === uid ? reactions[r.kind].button : `${who(r.user_id)} ${reactions[r.kind].said}`}</span>))}</p>
        )}
        {comments.map((c) => (
          <p className="said" key={c.id}><b>{who(c.user_id)}</b> {c.text}
            {c.user_id === uid && <button type="button" aria-label="Antwort löschen" onClick={() =>
              deleteComment(c.id).then(onChange).catch((e) => toast(explain(e)))}>löschen</button>}</p>
        ))}
        {n.shared && inGroup && (!own || comments.length > 0 || n.reactions.length > 0) && (open ? (
          <div className="answer">
            {!own && <div className="row">{choices[n.kind].map((k) => (
              <Btn key={k} look="soft" aria-pressed={mine === k} onClick={() => toggle(k)}>{reactions[k].button}</Btn>))}</div>}
            <form className="row" onSubmit={(e) => { e.preventDefault(); send().catch((er) => toast(explain(er))) }}>
              <input value={text} maxLength={280} aria-label="Antwort" placeholder={own ? 'Erzähl' : 'Oder schreib was'} onChange={(e) => setText(e.target.value)} />
              <button className="btn btn-soft" disabled={!text.trim()}>Senden</button>
            </form>
          </div>
        ) : (
          <button type="button" className="answer-open" onClick={() => setOpen(true)}>{own ? 'Antworten' : mine ? 'Ändern oder antworten' : 'Reagieren'}</button>
        ))}
      </div>
    </article>
  )
}
