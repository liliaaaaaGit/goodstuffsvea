import type { Color } from './tags'
import { colors, figures } from './tags'
import { House } from './Street'

export type ProfileDraft = { name: string; figure: string; color: Color }
const colorNames: Record<Color, string> = { rose: 'Rosa', peach: 'Orchidee', butter: 'Veilchen', mint: 'Eisblau', sky: 'Himmel', lilac: 'Flieder' }

export function ProfileForm({ value, onChange }: { value: ProfileDraft; onChange: (p: ProfileDraft) => void }) {
  const set = (p: Partial<ProfileDraft>) => onChange({ ...value, ...p })
  return (
    <div className="profile-form">
      <div className="profile-top">
        <House r={{ id: 'x', ...value, lit: true }} shape={0} label="Vorschau von deinem Haus" />
        <label>Dein Name<input value={value.name} maxLength={24} autoComplete="given-name" onChange={(e) => set({ name: e.target.value })} /></label>
      </div>
      <fieldset><legend>Wer wohnt da?</legend>
        <div className="picks">{figures.map((f) => (
          <button type="button" key={f} aria-pressed={f === value.figure} onClick={() => set({ figure: f })}>{f}</button>))}</div>
      </fieldset>
      <fieldset><legend>Hausfarbe</legend>
        <div className="swatches">{colors.map((c) => (
          <button type="button" key={c} data-color={c} aria-label={colorNames[c]} aria-pressed={c === value.color} onClick={() => set({ color: c })} />))}</div>
      </fieldset>
    </div>
  )
}
