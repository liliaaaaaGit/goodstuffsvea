import { createClient } from '@supabase/supabase-js'
import type { Color, Kind } from './tags'

// Beide Werte sind öffentlich. Wer was sehen darf, regelt die Datenbank (supabase/01_schema.sql).
export const SUPABASE_URL = 'https://mpxhahokzatdpoyakdzw.supabase.co'
export const SUPABASE_KEY = 'sb_publishable__svFeJa6ourVCkJFFL1liQ_3v9rwYmk'
export const db = createClient(SUPABASE_URL, SUPABASE_KEY)

export type Profile = {
  id: string; name: string; figure: string; color: Color
  group_id: string | null; joined_on: string | null; joined_at: string | null
}
export type Group = { id: string; name: string; invite_code: string; owner_id: string | null }
export type Settings = {
  user_id: string; reminder_on: boolean; reminder_time: string; reminder_days: number[]; timezone: string
}
export type ReactionKind = 'joy' | 'laugh' | 'more' | 'same' | 'hug'
export type Reaction = { note_id: string; user_id: string; kind: ReactionKind }
export type Comment = { id: string; note_id: string; user_id: string; text: string; created_at: string }
export type Note = {
  id: string; user_id: string; day: string; kind: Kind; slot: number
  text: string; detail: string | null; tag: string; shared: boolean; created_at: string
  reactions: Reaction[]; comments: Comment[]
}
export type Draft = { kind: Kind; slot: number; text: string; detail: string; tag: string | null; shared: boolean }

type Res<T> = { data: T | null; error: { message: string } | null }
async function must<T>(q: PromiseLike<Res<T>>): Promise<T> {
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return data as T
}

export type Me = { profile: Profile | null; settings: Settings | null; group: Group | null; members: Profile[] }

export async function loadMe(uid: string): Promise<Me> {
  const [profiles, settings, groups] = await Promise.all([
    must<Profile[]>(db.from('profiles').select('*').order('joined_at')),
    must<Settings | null>(db.from('settings').select('*').eq('user_id', uid).maybeSingle()),
    must<Group[]>(db.from('groups').select('*')),
  ])
  const profile = profiles.find((p) => p.id === uid) ?? null
  return { profile, settings, group: groups[0] ?? null, members: profiles }
}

export const saveProfile = (uid: string, p: Pick<Profile, 'name' | 'figure' | 'color'>, isNew: boolean) =>
  isNew
    ? must(db.from('profiles').insert({ id: uid, ...p }))
    : must(db.from('profiles').update(p).eq('id', uid))

export const createSettings = (uid: string, timezone: string) =>
  must(db.from('settings').insert({ user_id: uid, timezone }))
export const saveSettings = (uid: string, s: Partial<Omit<Settings, 'user_id'>>) =>
  must(db.from('settings').update(s).eq('user_id', uid))

const full = '*, reactions(*), comments(*)'
export const loadDay = (day: string) =>
  must<Note[]>(db.from('notes').select(full).eq('day', day).order('kind').order('slot'))
export const loadSpan = (from: string, to: string) =>
  must<Note[]>(db.from('notes').select('*').gte('day', from).lte('day', to).order('day', { ascending: false }).order('slot'))
export const loadOld = (uid: string, before: string) =>
  must<Note[]>(db.from('notes').select('*').eq('user_id', uid).eq('kind', 'good').lt('day', before)
    .order('day', { ascending: false }).limit(500))

export async function loadAllMine(uid: string) {
  const out: Note[] = []
  for (let i = 0; ; i += 1000) {
    const page = await must<Note[]>(db.from('notes').select('*').eq('user_id', uid)
      .order('day').order('kind').order('slot').range(i, i + 999))
    out.push(...page)
    if (page.length < 1000) return out
  }
}

export const saveDay = (day: string, notes: Draft[]) => must(db.rpc('save_day', { p_day: day, p_notes: notes }))

export const react = (uid: string, note: string, kind: ReactionKind | null) =>
  kind
    ? must(db.from('reactions').upsert({ note_id: note, user_id: uid, kind }))
    : must(db.from('reactions').delete().eq('note_id', note).eq('user_id', uid))
export const comment = (uid: string, note: string, text: string) =>
  must(db.from('comments').insert({ note_id: note, user_id: uid, text }))
export const deleteComment = (id: string) => must(db.from('comments').delete().eq('id', id))

export const createGroup = (name: string) => must(db.rpc('create_group', { p_name: name }))
export const joinGroup = (code: string) => must(db.rpc('join_group', { p_code: code }))
export const peekGroup = (code: string) => must<string | null>(db.rpc('peek_group', { p_code: code }))
export const leaveGroup = () => must(db.rpc('leave_group'))
export const removeMember = (id: string) => must(db.rpc('remove_member', { p_user: id }))
export const deleteMe = () => must(db.rpc('delete_me'))

export function explain(e: unknown) {
  const m = e instanceof Error ? e.message : String(e)
  if (/unknown_code/.test(m)) return 'Den Code gibt es nicht. Lass dir den Link nochmal schicken.'
  if (/group_full/.test(m)) return 'Die Gruppe ist voll, mehr als 12 gehen nicht.'
  if (/day_out_of_range/.test(m)) return 'Nachtragen geht nur für die letzten 7 Tage.'
  if (/Invalid login/i.test(m)) return 'E-Mail oder Passwort stimmt nicht.'
  if (/already registered/i.test(m)) return 'Zu der E-Mail gibt es schon ein Konto. Melde dich einfach an.'
  if (/Email not confirmed/i.test(m)) return 'Bestätige zuerst den Link in deiner E-Mail.'
  if (/rate limit/i.test(m)) return 'Gerade zu viele Versuche. Probier es in einer Stunde nochmal.'
  if (/password/i.test(m)) return 'Das Passwort ist zu einfach. Nimm mindestens 8 Zeichen.'
  if (/fetch|network|load failed/i.test(m)) return 'Keine Verbindung. Prüf dein Internet und probier es nochmal.'
  return 'Das hat nicht geklappt. Probier es nochmal.'
}
