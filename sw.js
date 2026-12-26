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

// The server writes the alert in English. It is put into Swahili here if the app is set to it.
const SWAHILI = {
  'sent you a message': 'amekutumia ujumbe', 'added you to a squad': 'amekuongeza kwenye kikosi', 'liked your reel': 'amependa reel yako',
  'commented on your reel': 'ametoa maoni kwenye reel yako', 'updated a tournament you joined': 'amesasisha mashindano uliyojiunga nayo',
  'reported a player': 'ameripoti mchezaji', 'started following you': 'ameanza kukufuata', 'shared a new post': 'amechapisha posti mpya',
  'shared a new reel': 'amechapisha reel mpya', 'invited you to play': 'amekualika mcheze', 'accepted your invite': 'amekubali mwaliko wako',
  'sent you an update': 'amekutumia taarifa'
};
async function translated(body) {
  let swahili = false;
  try { swahili = await (await (await caches.open('gs-lang')).match('lang'))?.text() === 'sw'; } catch {}
  if (!body) return swahili ? 'Una arifa mpya' : 'You have a new notification';
  const [, name, rest] = /^(@\S+) (.*)$/.exec(body) || [];
  return swahili && SWAHILI[rest] ? `${name} ${SWAHILI[rest]}` : body;
}

self.addEventListener('push', e => {
  let note = {};
  try { note = e.data.json(); } catch {}
  e.waitUntil(translated(note.body).then(body => self.registration.showNotification('GamersSpot', {
    body, icon: 'icon-192.png',
    tag: `${note.type}:${note.ref}`, renotify: true, data: { type: note.type, ref: note.ref }
  })).then(() => clients.matchAll({ type: 'window' }))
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
