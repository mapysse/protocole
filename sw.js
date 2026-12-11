// ===== Service worker : rend le site installable comme une app (Chrome : « Installer Protocole ») =====
// Réseau d'abord, toujours : on voit la dernière version du site dès qu'elle est en ligne.
// Sans réseau, on ressert la dernière copie des pages, styles, scripts et images déjà vus.
// Supabase et les autres sites ne passent jamais par ici.
const CACHE = 'jdc-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r).then(rep => {
      if (rep.ok) { const copie = rep.clone(); caches.open(CACHE).then(c => c.put(r, copie)); }
      return rep;
    }).catch(() => caches.match(r, { ignoreSearch: r.mode === 'navigate' }))
  );
});
