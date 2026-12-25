// Network first, with the last copy of the app's own files as a fallback. Database traffic is never cached.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open('gs-v1').then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});

// Use a new version of this file straight away.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

self.addEventListener('push', e => {
  let note = {};
  try { note = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification('GamersSpot', {
    body: note.body || 'You have a new notification', icon: 'icon-192.png',
    tag: `${note.type}:${note.ref}`, renotify: true, data: { type: note.type, ref: note.ref }
  }).then(() => clients.matchAll({ type: 'window' }))
    .then(open => open.forEach(w => w.postMessage({ shown: true }))));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { type, ref } = e.notification.data || {};
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(open => {
    // privacy.html cannot handle the message, so only reuse the app itself.
    const app = open.find(w => !w.url.includes('privacy.html'));
    if (app) { app.postMessage({ type, ref }); return app.focus(); }
    return clients.openWindow(`./#open=${encodeURIComponent(`${type}:${ref}`)}`);
  }));
});
