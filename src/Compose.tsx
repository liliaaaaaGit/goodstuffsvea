import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { explain, saveDay, type Draft, type Note } from './db'
import { recall, remember } from './store'
import { examplesFor, guessTag, tagOf, tagsFor } from './tags'
import { Btn } from './ui'

const empty = (kind: Draft['kind'], slot: number, inGroup: boolean): Draft =>
  ({ kind, slot, text: '', detail: '', tag: null, shared: kind === 'good' && inGroup })

export function Compose({ uid, day, mine, inGroup, onSaved, onCancel }: {
  uid: string; day: string; mine: Note[]; inGroup: boolean; onSaved: () => Promise<void>; onCancel?: () => void
}) {
  const key = `draft:${uid}:${day}`
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    const saved = !mine.length && recall(key)
    if (saved) try { return JSON.parse(saved) } catch { /* neu anfangen */ }
    return ([['good', 1], ['good', 2], ['good', 3], ['grow', 1]] as const).map(([kind, slot]) => {
      const n = mine.find((m) => m.kind === kind && m.slot === slot)
      return n ? { kind, slot, text: n.text, detail: n.detail ?? '', tag: n.tag, shared: n.shared } : empty(kind, slot, inGroup)
    })
  })
  const [growOpen, setGrowOpen] = useState(drafts[3].text !== '')
  const [msg, setMsg] = useState('')
  useEffect(() => { if (!mine.length) remember(key, drafts.some((d) => d.text) ? JSON.stringify(drafts) : null) }, [drafts, key, mine.length])

  const set = (i: number, p: Partial<Draft>) => setDrafts((ds) => ds.map((d, j) => (i === j ? { ...d, ...p } : d)))
  const filled = drafts.filter((d) => d.text.trim())
  const examples = examplesFor(day)

  async function save() {
    try {
      await saveDay(day, filled.map((d) => ({ ...d, tag: d.tag ?? guessTag(d.kind, d.text) })))
    } catch (e) { return setMsg(explain(e) + ' Dein Text bleibt hier stehen.') }
    remember(key, null)
    await onSaved()
  }

  return (
    <form className="compose" onSubmit={(e) => e.preventDefault()}>
      <ol className="goods">
        {drafts.slice(0, 3).map((d, i) => (
          <li key={i}>
            <Field d={d} set={(p) => set(i, p)} label={`Schöner Moment ${i + 1}`} placeholder={examples[i]} inGroup={inGroup}
              detailLabel="Was hat dazu beigetragen?" detailButton="Warum?" />
          </li>
        ))}
      </ol>
      {growOpen ? (
        <section className="grow">
          <h3>Was hätte besser laufen können?</h3>
          <Field d={drafts[3]} set={(p) => set(3, p)} label="Was hätte besser laufen können" placeholder="Ich war wieder 20 Minuten zu spät" inGroup={inGroup}
            detailLabel="Was probierst du nächstes Mal?" detailPlaceholder="Jacke schon vorher anziehen" />
        </section>
      ) : (
        <button type="button" className="grow-open" onClick={() => setGrowOpen(true)}>
          <b>Etwas fürs nächste Mal</b><small>Kein Muss. Bleibt bei dir, außer du teilst es.</small>
        </button>
      )}
      {msg && <p className="form-msg" role="alert">{msg}</p>}
      <div className="row compose-end">
        <Btn onClick={save} disabled={!filled.length}>{mine.length ? 'Speichern' : 'Licht an'}</Btn>
        {onCancel && <Btn look="text" onClick={onCancel}>Abbrechen</Btn>}
      </div>
    </form>
  )
}

function Field({ d, set, label, placeholder, detailLabel, detailButton, detailPlaceholder, inGroup }: {
  d: Draft; set: (p: Partial<Draft>) => void; label: string; placeholder: string
  detailLabel: string; detailButton?: string; detailPlaceholder?: string; inGroup: boolean
}) {
  const [tagsOpen, setTagsOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(!detailButton || d.detail !== '')
  const tag = tagOf(d.kind, d.tag ?? guessTag(d.kind, d.text))
  const has = d.text.trim() !== ''
  return (
    <div className="field" data-color={has ? tag.color : undefined}>
      <Grow value={d.text} label={label} placeholder={placeholder} onChange={(text) => set({ text })} />
      {has && detailOpen && (
        <label className="detail">{detailLabel}<Grow value={d.detail} label={detailLabel} placeholder={detailPlaceholder} onChange={(detail) => set({ detail })} /></label>
      )}
      {has && (
        <div className="field-tools">
          <button type="button" className="chip" aria-expanded={tagsOpen} onClick={() => setTagsOpen(!tagsOpen)}>
            <span aria-hidden>{tag.icon}</span>{tag.label}
          </button>
          {!detailOpen && <button type="button" className="chip" onClick={() => setDetailOpen(true)}>{detailButton}</button>}
          {inGroup && (
            <button type="button" className="chip" aria-pressed={d.shared} onClick={() => set({ shared: !d.shared })}>
              {d.shared ? 'Sehen alle' : 'Nur für mich'}
            </button>
          )}
        </div>
      )}
      {has && tagsOpen && (
        <div className="tag-list">{tagsFor(d.kind).map((t) => (
          <button type="button" key={t.id} className="chip" data-color={t.color} aria-pressed={t.id === tag.id}
            onClick={() => { set({ tag: t.id }); setTagsOpen(false) }}><span aria-hidden>{t.icon}</span>{t.label}</button>))}</div>
      )}
    </div>
  )
}

function Grow({ value, label, placeholder, onChange }: { value: string; label: string; placeholder?: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  }, [value])
  return <textarea ref={ref} rows={1} maxLength={280} value={value} aria-label={label} placeholder={placeholder}
    onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} />
}
