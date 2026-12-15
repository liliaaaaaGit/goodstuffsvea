import type { Profile } from './db'

export type Resident = Pick<Profile, 'id' | 'name' | 'figure' | 'color'> & { lit: boolean; fresh?: boolean }

const roofs = [
  // Spitzdach, Treppengiebel, Runddach, Walmdach
  <path key="0" d="M6 62 50 16l44 46z" />,
  <path key="1" d="M12 62V48h13V36h13V24h24v12h13v12h13v14z" />,
  <path key="2" d="M12 62V50a38 34 0 0 1 76 0v12z" />,
  <path key="3" d="M6 62 24 30h52l18 32z" />,
]

export function House({ r, shape, label }: { r: Resident; shape: number; label?: string }) {
  return (
    <svg viewBox="0 0 100 168" data-color={r.color} className={`house ${r.lit ? 'is-lit' : ''} ${r.fresh ? 'is-fresh' : ''}`} role="img"
      aria-label={label ?? `${r.name}: ${r.lit ? 'Licht ist an' : 'noch dunkel'}`}>
      {shape % 4 !== 1 && shape % 4 !== 2 && <rect x="68" y="22" width="11" height="26" rx="2" className="chimney" />}
      <rect x="12" y="60" width="76" height="108" className="wall" />
      <g className="roof">{roofs[shape % 4]}</g>
      <circle cx="50" cy="94" r="46" className="glow" />
      <rect x="25" y="70" width="50" height="46" rx="9" className="pane" />
      <text x="50" y="106" textAnchor="middle" className="figure">{r.figure}</text>
      <rect x="21" y="114" width="58" height="6" rx="3" className="sill" />
      <path d="M39 168v-26a11 11 0 0 1 22 0v26z" className="door" />
      <circle cx="55" cy="154" r="1.8" className="knob" />
    </svg>
  )
}

/** Die Straße: ein Haus pro Person. Wer heute geschrieben hat, hat Licht an. */
export function Street({ residents, me, onPick }: { residents: Resident[]; me?: string; onPick?: (id: string) => void }) {
  const perRow = residents.length <= 5 ? 5 : Math.min(6, Math.ceil(residents.length / 2))
  const rows: Resident[][] = []
  for (let i = 0; i < residents.length; i += perRow) rows.push(residents.slice(i, i + perRow))
  return (
    <div className="street">
      {rows.reverse().map((row, i) => (
        <div className="street-row" key={i} style={{ '--n': Math.max(row.length, rows.length > 1 ? perRow : 3) } as React.CSSProperties}>
          {row.map((r) => {
            const shape = residents.indexOf(r)
            return onPick ? (
              <button type="button" key={r.id} className="plot" onClick={() => onPick(r.id)}>
                <House r={r} shape={shape} /><span aria-hidden>{r.id === me ? 'Du' : r.name}</span>
              </button>
            ) : (
              <div key={r.id} className="plot"><House r={r} shape={shape} /></div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
