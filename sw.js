// EnoRicordo — service worker
// Scopo: la app deve aprirsi anche senza rete (cantina interrata, roaming spento)
// e le foto scattate offline non devono andare perse.

const CACHE = 'eno-v16';
const GUSCIO = ['/', '/index.html', '/manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(GUSCIO)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);

  // le chiamate all'API non si mettono in cache come il guscio:
  // si prova la rete, e se manca si serve l'ultima risposta buona
  if (url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET') return;            // POST/PUT/DELETE: li gestisce la coda
    e.respondWith(
      fetch(req)
        .then(r => {
          const copia = r.clone();
          caches.open(CACHE).then(c => c.put(req, copia));
          return r;
        })
        .catch(() => caches.match(req).then(r => r || new Response(
          JSON.stringify({ error: 'offline', offline: true }),
          { status: 200, headers: { 'Content-Type': 'application/json' } })))
    );
    return;
  }

  // foto e guscio: prima la cache, poi la rete
  e.respondWith(
    caches.match(req).then(c => c || fetch(req).then(r => {
      if (r.ok && (url.pathname.startsWith('/foto/') || req.destination === 'document')) {
        const copia = r.clone();
        caches.open(CACHE).then(cc => cc.put(req, copia));
      }
      return r;
    }).catch(() => caches.match('/index.html')))
  );
});
