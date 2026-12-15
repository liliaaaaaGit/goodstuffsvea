// Kleine Merkzettel im Browser. Kann leer zurückkommen, die App muss damit leben.
export function remember(key: string, value: string | null) {
  try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value) } catch { /* egal */ }
}
export function recall(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

export type Night = 'off' | 'on' | 'auto'
export const getNight = () => (recall('night') as Night | null) ?? 'off'
export function applyNight(n: Night = getNight()) {
  const dark = n === 'on' || (n === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.night = String(dark)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#171b3d' : '#c8dcf9')
}

/** Einladungscode aus dem Link holen und bis nach der Anmeldung merken. */
export function takeInvite() {
  const url = new URL(location.href)
  const code = url.searchParams.get('g')
  if (code) {
    remember('invite', code)
    url.searchParams.delete('g')
    history.replaceState(null, '', url.pathname + url.search + url.hash)
  }
  return recall('invite')
}
