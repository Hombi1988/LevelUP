// Level UP – Offline-Cache. Bei jeder neuen Version CACHE hochzählen.
const CACHE = 'levelup-v20';
const DATEIEN = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const NETZ_WARTEZEIT = 2500;   // so lange wird höchstens aufs Netz gewartet (ms)

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// Zuerst die neueste Version vom Server – aber nur, wenn sie schnell kommt.
// Kein Netz oder hängende Verbindung (Funkloch, WLAN ohne Internet): sofort bzw. nach kurzer Zeit aus dem Speicher.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;

  const ausNetz = fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r && r.ok){
      const kopie = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, kopie)).catch(() => {});
    }
    return r;
  });
  // Spät eintreffende Antwort trotzdem noch speichern (fürs nächste Öffnen)
  e.waitUntil(ausNetz.catch(() => {}));

  e.respondWith((async () => {
    const gespeichert = await caches.match(e.request, { ignoreSearch: true }) ||
      (e.request.mode === 'navigate' ? await caches.match('./index.html') : undefined);
    if (!gespeichert) return ausNetz.catch(() => caches.match('./index.html'));
    const warten = self.navigator && self.navigator.onLine === false ? 0 : NETZ_WARTEZEIT;
    const zeitUm = new Promise(res => setTimeout(() => res(null), warten));
    const antwort = await Promise.race([ausNetz.catch(() => null), zeitUm]);
    return antwort && antwort.ok ? antwort : gespeichert;
  })());
});
