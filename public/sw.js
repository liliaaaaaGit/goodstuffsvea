// Nur für Push-Nachrichten. Bewusst kein Cache, damit niemand auf einer alten Version hängt.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let msg = { title: 'Yo, wie war dein Tag?', body: 'Drei gute Sachen. Dauert zwei Sekunden.' }
  try { msg = { ...msg, ...e.data.json() } } catch { /* Standardtext */ }
  e.waitUntil(self.registration.showNotification(msg.title, {
    body: msg.body, icon: '/icon-192.png', badge: '/badge.png', tag: 'good-stuff',
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    return open[0] ? open[0].focus() : self.clients.openWindow('/')
  })())
})
