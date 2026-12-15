import { useEffect, useState } from 'react'
import { db, deleteMe, explain, leaveGroup, loadAllMine, removeMember, saveProfile, saveSettings, type Me } from './db'
import { InviteButton } from './Invite'
import { GroupStep } from './Onboarding'
import { ProfileForm, type ProfileDraft } from './ProfileForm'
import { canPromptInstall, disablePush, enablePush, isInstalled, isIOS, isMobile, promptInstall, pushPossible, sendTest } from './push'
import { applyNight, getNight, remember, type Night } from './store'
import { tagOf } from './tags'
import { Btn, Confirm, Segments, Switch, toast } from './ui'

const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

export function MePage({ uid, me, reload }: { uid: string; me: Me; reload: () => Promise<void> }) {
  const [p, setP] = useState<ProfileDraft>(me.profile!)
  const changed = p.name !== me.profile!.name || p.figure !== me.profile!.figure || p.color !== me.profile!.color
  const [night, setNight] = useState<Night>(getNight)
  const owner = me.group?.owner_id === uid

  return (
    <div className="page me">
      <h1>Du</h1>
      <Install />
      <Reminder uid={uid} me={me} reload={reload} />

      <section>
        <h2>{me.group ? me.group.name : 'Deine Leute'}</h2>
        {me.group ? (
          <>
            <ul className="members">{me.members.map((m) => (
              <li key={m.id}><span className="badge" data-color={m.color} aria-hidden>{m.figure}</span>{m.id === uid ? 'Du' : m.name}
                {owner && m.id !== uid && <Confirm label="Entfernen" question={`${m.name} aus der Straße entfernen? Danach gilt ein neuer Einladungslink.`}
                  action="Entfernen" onConfirm={async () => { await removeMember(m.id); await reload() }} />}</li>))}</ul>
            <InviteButton group={me.group} />
            <p className="fine">Wer neu dazukommt, sieht nur, was ab dann geschrieben wird.</p>
            <Confirm label="Gruppe verlassen" question="Die anderen sehen deine Einträge dann nicht mehr. Deine eigenen behältst du."
              action="Verlassen" onConfirm={async () => { remember('solo', '1'); await leaveGroup(); await reload() }} />
          </>
        ) : <GroupStep onDone={reload} />}
      </section>

      <section>
        <h2>Dein Haus</h2>
        <ProfileForm value={p} onChange={setP} />
        {changed && <Btn disabled={!p.name.trim()} onClick={async () => {
          await saveProfile(uid, { name: p.name.trim(), figure: p.figure, color: p.color }, false); await reload(); toast('Haus gespeichert')
        }}>Haus speichern</Btn>}
      </section>

      <section>
        <h2>Farben</h2>
        <Segments label="Farben" value={night} onChange={(n) => { setNight(n); remember('night', n); applyNight(n) }}
          options={[['off', 'Pastell'], ['on', 'Nacht'], ['auto', 'Wie das Handy']]} />
      </section>

      <section>
        <h2>Warum so?</h2>
        <details><summary>Drei gute Dinge, mit Warum</summary><p>Die Übung kommt aus der Positiven Psychologie (Seligman und Team, 2005). Das Warum gehört dazu: Es zeigt dir, was du selbst wieder herstellen kannst. Wie stark es wirkt, ist je nach Studie verschieden. Wunder verspricht hier niemand.</p></details>
        <details><summary>Keine Streaks</summary><p>Ein verpasster Abend kostet nichts und wird nirgends gezählt. Du sollst hier nicht auch noch was leisten müssen. Ein paar Abende pro Woche reichen völlig.</p></details>
        <details><summary>Erst schreiben, dann lesen</summary><p>So denkst du an deinen eigenen Tag, statt ihn mit dem von anderen zu vergleichen.</p></details>
        <details><summary>„Erzähl mehr“ statt Likes</summary><p>Gute Nachrichten tun mehr, wenn jemand echt darauf eingeht. Deshalb gibt es Antworten statt Zahlen.</p></details>
        <details><summary>Wenn es länger schwer ist</summary><p>Dafür ist diese App zu klein. Sprich mit jemandem, dem du vertraust, oder ruf die Telefonseelsorge an, kostenlos und rund um die Uhr: <a href="tel:08001110111">0800 1110111</a>. Im Notfall 112.</p></details>
      </section>

      <section>
        <h2>Deine Daten</h2>
        <p className="fine">„Nur für mich“ heißt: Niemand in der Gruppe sieht es. Wer die App betreibt, könnte technisch in die Datenbank schauen.</p>
        <Btn look="soft" onClick={() => exportAll(uid)}>Alle Einträge herunterladen</Btn>
        <div className="row">
          <Btn look="text" onClick={async () => { await disablePush().catch(() => {}); await db.auth.signOut() }}>Abmelden</Btn>
          <Confirm label="Konto löschen" question="Alle deine Einträge und Antworten werden endgültig gelöscht." action="Endgültig löschen"
            onConfirm={async () => { await disablePush().catch(() => {}); await deleteMe(); await db.auth.signOut({ scope: 'local' }) }} />
        </div>
      </section>
    </div>
  )
}

function Install() {
  const [, tick] = useState(0)
  useEffect(() => {
    const f = () => tick((n) => n + 1)
    addEventListener('can-install', f)
    return () => removeEventListener('can-install', f)
  }, [])
  if (isInstalled() || !isMobile) return null
  return (
    <section className="install">
      <h2>Auf den Home-Bildschirm</h2>
      {isIOS ? (
        <ol>
          <li>Öffne diese Seite in Safari.</li>
          <li>Tippe auf Teilen und dann auf „Zum Home-Bildschirm“.</li>
          <li>Öffne good stuff von dort und melde dich einmal neu an.</li>
        </ol>
      ) : canPromptInstall() ? <Btn onClick={promptInstall}>App installieren</Btn>
        : <p>Öffne das Menü vom Browser und tippe auf „Zum Startbildschirm hinzufügen“.</p>}
      {isIOS && <p className="fine">Ohne das lässt das iPhone keine Erinnerungen zu.</p>}
    </section>
  )
}

function Reminder({ uid, me, reload }: { uid: string; me: Me; reload: () => Promise<void> }) {
  const s = me.settings!
  const [on, setOn] = useState(s.reminder_on)
  const [time, setTime] = useState(s.reminder_time.slice(0, 5))
  const [days, setDays] = useState(s.reminder_days)
  const [msg, setMsg] = useState('')
  const needsInstall = !pushPossible() && isIOS

  async function save(patch: Parameters<typeof saveSettings>[1]) {
    try { await saveSettings(uid, patch); setMsg(''); await reload() } catch (e) { setMsg(explain(e)) }
  }
  async function toggle(want: boolean) {
    setMsg('')
    if (want) {
      try {
        const r = await enablePush()
        if (r === 'unsupported') return setMsg(needsInstall ? 'Leg good stuff zuerst auf den Home-Bildschirm, dann klappt es.' : 'Dieser Browser kann keine Erinnerungen.')
        if (r === 'denied') return setMsg('Mitteilungen sind blockiert. Erlaub sie in den Einstellungen von deinem Handy.')
      } catch (e) { return setMsg(explain(e)) }
    }
    setOn(want)
    await save({ reminder_on: want })
  }
  const late = time < '05:00'
  return (
    <section>
      <h2>Erinnerung</h2>
      <Switch on={on} onChange={toggle} label="Abends erinnern" hint="Nur, wenn du noch nichts geschrieben hast." />
      {msg && <p className="form-msg" role="alert">{msg}</p>}
      {on && (
        <>
          <label className="time">Uhrzeit<input type="time" value={time} onChange={(e) => setTime(e.target.value)}
            onBlur={() => time && time !== s.reminder_time.slice(0, 5) && save({ reminder_time: time })} /></label>
          {late && <p className="fine">Bis 5 Uhr zählt alles noch zum Vorabend.</p>}
          <div className="days" role="group" aria-label="An welchen Abenden">{weekdays.map((w, i) => {
            const n = i + 1
            return <button type="button" key={w} aria-pressed={days.includes(n)} onClick={() => {
              const next = days.includes(n) ? days.filter((d) => d !== n) : [...days, n].sort()
              setDays(next); save({ reminder_days: next })
            }}>{w}</button>
          })}</div>
          <Btn look="soft" onClick={async () => {
            const r = await sendTest()
            toast(r.sent ? 'Testnachricht ist unterwegs' : 'Kein Gerät gefunden. Schalte die Erinnerung einmal aus und wieder an.')
          }}>Testnachricht schicken</Btn>
        </>
      )}
    </section>
  )
}

async function exportAll(uid: string) {
  const notes = await loadAllMine(uid)
  if (!notes.length) return toast('Du hast noch nichts geschrieben')
  const lines = notes.map((n) => `${n.day}  ${n.kind === 'good' ? 'Schön' : 'Fürs nächste Mal'} (${tagOf(n.kind, n.tag).label}): ${n.text}${n.detail ? ` | ${n.detail}` : ''}`)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }))
  a.download = 'good-stuff.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
