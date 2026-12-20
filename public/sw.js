// Tez Agência: service worker simples. Deixa o painel instalável e mostra os avisos de agendamento novo.
// Não guarda dados de clientes em cache; só abre a casca do app quando estiver sem internet.
const CACHE = 'tez-casca-v2';
self.addEventListener('install', (ev) => { self.skipWaiting(); ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './app/estilo.css']).catch(() => {}))); });
self.addEventListener('activate', (ev) => { ev.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (ev) => {
  const r = ev.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  if (r.mode === 'navigate') ev.respondWith(fetch(r).catch(() => caches.match('./')));
});
self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  ev.waitUntil(self.clients.matchAll({ type: 'window' }).then((ws) => (ws[0] ? ws[0].focus() : self.clients.openWindow('./painel'))));
});
