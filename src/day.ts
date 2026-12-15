// Ein Tag endet um 5 Uhr morgens, genau wie in der Datenbank (private.logical_day).
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function today(now = new Date()) {
  const d = new Date(now)
  d.setHours(d.getHours() - 5)
  return iso(d)
}
const parse = (day: string) => new Date(day + 'T12:00:00')
export function addDays(day: string, n: number) {
  const d = parse(day)
  d.setDate(d.getDate() + n)
  return iso(d)
}
export function daysBetween(a: string, b: string) {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5)
}
const fmt = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', o).format(parse(day))

export function dayTitle(day: string) {
  const n = daysBetween(day, today())
  if (n === 0) return 'Heute'
  if (n === 1) return 'Gestern'
  return fmt(day, { weekday: 'long' })
}
export const longDate = (day: string) => fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDate = (day: string) => fmt(day, { weekday: 'short', day: 'numeric', month: 'short' })
export const weekdayLetter = (day: string) => fmt(day, { weekday: 'short' })
export const dayNumber = (day: string) => parse(day).getDate()
/** 1 = Montag … 7 = Sonntag */
export const isoWeekday = (day: string) => parse(day).getDay() || 7

export type Span = 'week' | 'month'
export function spanOf(day: string, span: Span) {
  if (span === 'week') {
    const from = addDays(day, 1 - isoWeekday(day))
    return { from, to: addDays(from, 6) }
  }
  const from = day.slice(0, 8) + '01'
  const d = parse(from)
  d.setMonth(d.getMonth() + 1, 0)
  return { from, to: iso(d) }
}
export function spanTitle(day: string, span: Span) {
  const { from, to } = spanOf(day, span)
  if (span === 'month') return fmt(from, { month: 'long', year: 'numeric' })
  if (from === spanOf(today(), 'week').from) return 'Diese Woche'
  return `${fmt(from, { day: 'numeric', month: 'short' })} bis ${fmt(to, { day: 'numeric', month: 'short' })}`
}
export function listDays(from: string, to: string) {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}
