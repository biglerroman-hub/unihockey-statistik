/* Unihockey Emme – Offline-Speicher für die App selbst.
   Die Daten (Spiele, Spieler) gehen NIE über diesen Speicher, nur die App-Dateien. */
const V = 'uh-app-v1';
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    try { const r = await fetch(LIB, { mode: 'cors' }); if (r.ok) await c.put(LIB, r); } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* Zuerst Internet (damit Updates sofort ankommen), nach 3,5 s oder ohne Netz die gespeicherte Version. */
async function netFirst(req, key) {
  const c = await caches.open(V);
  const net = fetch(req).then(r => { if (r && r.ok) c.put(key, r.clone()); return r; });
  const cached = c.match(key, { ignoreSearch: true });
  try {
    return await Promise.race([net, new Promise((_, no) => setTimeout(() => no('slow'), 3500))]);
  } catch (_) {
    const m = await cached; if (m) return m;
    return net;
  }
}
/* Zuerst gespeicherte Version, im Hintergrund auffrischen. */
async function cacheFirst(req, key) {
  const c = await caches.open(V);
  const m = await c.match(key, { ignoreSearch: true });
  const net = fetch(req).then(r => { if (r && r.ok) c.put(key, r.clone()); return r; }).catch(() => m);
  return m || net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.href.startsWith(LIB)) { e.respondWith(cacheFirst(req, LIB)); return; }
  if (url.origin !== location.origin) return; // Supabase, YouTube, Google Maps: nie abfangen
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  const rel = url.pathname.slice(scope.pathname.length);
  if (req.mode === 'navigate' || rel === '' || rel === 'index.html') { e.respondWith(netFirst(req, './index.html')); return; }
  if (rel === 'config.js' || rel === 'manifest.webmanifest') { e.respondWith(netFirst(req, './' + rel)); return; }
  if (/\.(png|jpg|svg|ico|webp)$/.test(rel)) { e.respondWith(cacheFirst(req, './' + rel)); return; }
});
