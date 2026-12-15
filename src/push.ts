import { SUPABASE_KEY, SUPABASE_URL, db } from './db'

export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isMobile = isIOS || /Android/.test(navigator.userAgent)
export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export function registerWorker() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
}

const bytes = (b64: string) =>
  Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

/** Meldet dieses Gerät an. Muss direkt aus einem Tippen heraus laufen, sonst fragt iOS nicht. */
export async function enablePush(ask = true): Promise<'ok' | 'denied' | 'unsupported'> {
  if (!pushPossible()) return 'unsupported'
  const permission = ask ? await Notification.requestPermission() : Notification.permission
  if (permission !== 'granted') return 'denied'
  const reg = await navigator.serviceWorker.ready
  const { data: key, error } = await db.rpc('push_public_key')
  if (error || !key) throw new Error(error?.message ?? 'no push key')
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }))
  const { endpoint, keys } = sub.toJSON()
  const saved = await db.rpc('save_push', { p_endpoint: endpoint, p_p256dh: keys!.p256dh, p_auth: keys!.auth })
  if (saved.error) throw new Error(saved.error.message)
  return 'ok'
}

/** Beim Abmelden: Dieses Gerät soll keine Nachrichten mehr für das Konto bekommen. */
export async function disablePush() {
  if (!pushPossible()) return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

export async function sendTest() {
  const { data } = await db.auth.getSession()
  const res = await fetch(`${SUPABASE_URL}/functions/v1/push`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${data.session?.access_token}`, apikey: SUPABASE_KEY },
  })
  if (!res.ok) throw new Error('push test ' + res.status)
  return (await res.json()) as { sent: number }
}

type InstallEvent = Event & { prompt: () => Promise<void> }
let installEvent: InstallEvent | null = null
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installEvent = e as InstallEvent
  dispatchEvent(new Event('can-install'))
})
export const canPromptInstall = () => installEvent !== null
export const promptInstall = () => installEvent?.prompt()
