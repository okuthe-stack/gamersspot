// The wording for every language, the same file the app uses.
importScripts('langs.js');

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

// The server writes the alert in English. It is put into the app's language here.
async function translated(body) {
  let code;
  try { code = await (await (await caches.open('gs-lang')).match('lang'))?.text(); } catch {}
  const words = DICT[code] || {};
  if (!body) return words['You have a new notification'] || 'You have a new notification';
  const [, name, rest] = /^(@\S+) (.*)$/.exec(body) || [];
  return words[rest] ? `${name} ${words[rest]}` : body;
}

self.addEventListener('push', e => {
  let note = {};
  try { note = e.data.json(); } catch {}
  e.waitUntil(translated(note.body).then(body => self.registration.showNotification('GamersSpot', {
    body, icon: 'icon-192.png',
    tag: `${note.type}:${note.ref}`, renotify: true,
    // A call keeps buzzing and stays up until it is looked at.
    ...(note.type === 'call' && { requireInteraction: true, vibrate: [500, 300, 500, 300, 500, 300, 500] }), data: { type: note.type, ref: note.ref }
  })).then(() => clients.matchAll({ type: 'window' }))
    .then(open => open.forEach(w => w.postMessage({ shown: true }))));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { type, ref } = e.notification.data || {};
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(open => {
    // The plain pages cannot handle the message, so only reuse the app itself.
    const app = open.find(w => !/(privacy|terms|safety|delete-account)(\.html)?($|[?#])/.test(w.url));
    if (app) { app.postMessage({ type, ref }); return app.focus(); }
    return clients.openWindow(`./#open=${encodeURIComponent(`${type}:${ref}`)}`);
  }));
});
