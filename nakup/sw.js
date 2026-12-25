/* Appka se vždycky otevírá z telefonu, takže naskočí hned a i bez signálu. Po nové verzi se dívá stránka sama,
   až když je otevřená. Označení verze doplní sestav.py podle obsahu souborů. */
const VERZE = 'nakup-eebd27ac7a';
const SOUBORY = ['manifest.webmanifest', 'ikona-192.png', 'ikona-512.png', 'ikona-maska.png', 'qr.js'];

self.addEventListener('install', e => {
  // Stránku si prohlížeč vezme z mezipaměti rovnou a service worker kvůli ní vůbec nebudí (Chrome 123 a novější).
  // Kde to neumí, vydá ji obsluha fetch níž.
  try { e.addRoutes?.({ condition: { requestMode: 'navigate', urlPattern: { pathname: new URL('./', location).pathname } }, source: { cacheName: VERZE } })?.catch(() => {}); } catch { /* jde to i bez zkratky */ }
  e.waitUntil((async () => {
    const r = await fetch('./', { cache: 'no-cache' }), stranka = await r.text();
    if (!r.ok || !stranka.includes(VERZE)) throw new Error('Server zatím vydává jinou verzi stránky'); // zkusí se to samo příště
    const c = await caches.open(VERZE);
    await c.addAll(SOUBORY.map(x => new Request(x, { cache: 'no-cache' })));
    await c.put('./', new Response(stranka, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  const stare = (await caches.keys()).filter(x => x.startsWith('nakup-') && x !== VERZE);
  await Promise.all(stare.map(x => caches.delete(x)));
  await self.clients.claim();
  // stránka z úplně první verze se sama načíst neumí, udělá se to za ni
  if (stare.includes('nakup-1')) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate('./').catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // databáze jde vždycky přímo
  e.respondWith(caches.open(VERZE).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request)).then(z => z || fetch(e.request)));
});

/* Co se napsalo bez signálu, odešle se, jakmile je síť, i když je appka zavřená */
const idb = (rezim, fn) => new Promise((ok, zle) => {
  const o = indexedDB.open('nakup', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('kv');
  o.onerror = () => zle(o.error);
  o.onsuccess = () => { const t = o.result.transaction('kv', rezim), q = fn(t.objectStore('kv')); t.oncomplete = () => { o.result.close(); ok(q && q.result); }; t.onerror = () => zle(t.error); };
});
self.addEventListener('sync', e => {
  if (e.tag !== 'odeslat') return;
  e.waitUntil((async () => {
    const f = await idb('readonly', s => s.get('fronta'));
    if (!f) return;
    const r = await fetch(f.u, { method: 'POST', body: f.b });
    if (!r.ok) throw new Error('Databáze odpověděla ' + r.status);
    await idb('readwrite', s => { s.put(f.d, 'hotovo'); s.delete('fronta'); });
  })());
});
