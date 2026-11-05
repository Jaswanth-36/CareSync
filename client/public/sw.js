/* CareSync service worker
 * 1) Offline app shell: the app opens and works without a network.
 * 2) Background reminders: today's schedule is stored on the device (IndexedDB)
 *    and checked here so a notification can fire even if the tab is closed
 *    (as long as the browser keeps the worker alive - see README for limits).
 */
const CACHE = 'caresync-shell-v5';
const SHELL = ['/', '/index.html', '/favicon.svg', '/manifest.webmanifest', '/icon-192.png'];

// Cache the app shell AND the hashed JS/CSS files the shell points to. Without the second part, the very
// first visit leaves the bundles uncached (they loaded before this worker took over) and the app opens blank
// when reopened offline.
async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.allSettled(SHELL.map((u) => cache.add(u)));
  try {
    const html = await (await fetch('/index.html', { cache: 'no-store' })).text();
    const assets = [...new Set((html.match(/(?:src|href)="(\/[^"]+\.(?:js|css|woff2?|png|svg))"/g) || []).map((m) => m.slice(m.indexOf('"') + 1, -1)))];
    await Promise.allSettled(assets.map((u) => cache.add(u)));
  } catch (e) { /* offline during install: the shell above is still cached */ }
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io')) return;

  if (req.mode === 'navigate') {
    // Network first, fall back to the cached shell when offline (SPA routing).
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Static assets: stale-while-revalidate.
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

/* ---------- tiny IndexedDB key-value store ---------- */
const idb = () =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open('caresync-sw', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
const kvGet = (key) =>
  idb().then(
    (db) =>
      new Promise((resolve) => {
        const r = db.transaction('kv').objectStore('kv').get(key);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => resolve(undefined);
      })
  );
const kvSet = (key, value) =>
  idb().then(
    (db) =>
      new Promise((resolve) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      })
  );

/* ---------- reminders ---------- */
const pad = (n) => String(n).padStart(2, '0');
const toUTC = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

// A reminder notification must not sit in the tray forever if nobody reacts to it.
const NOTIFICATION_LIFETIME_MS = 10 * 60 * 1000; // 10 minutes

async function closeOldNotifications() {
  try {
    const list = await self.registration.getNotifications();
    list.forEach((n) => {
      if (Date.now() - (n.timestamp || 0) > NOTIFICATION_LIFETIME_MS) n.close();
    });
  } catch (e) { /* not supported */ }
}

async function checkReminders() {
  await closeOldNotifications();
  const medicines = (await kvGet('medicines')) || [];
  const fired = (await kvGet('fired')) || {};
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  let changed = false;

  for (const k of Object.keys(fired)) {
    if (!k.includes(today)) {
      delete fired[k];
      changed = true;
    }
  }

  for (const med of medicines) {
    if (med.time !== time || today < med.startDate || today > med.endDate) continue;
    if (med.interval === 'Weekly' && Math.round((toUTC(today) - toUTC(med.startDate)) / 86400000) % 7 !== 0) continue;
    const key = `${med._id}|${today}|${time}`;
    if (fired[key]) continue;
    fired[key] = 1;
    changed = true;

    // If the app is open and visible it rings in-page; avoid a duplicate notification.
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (clientsList.some((c) => c.visibilityState === 'visible')) continue;

    await self.registration.showNotification('Time for your medicine', {
      body: `${med.name} - ${med.dosage}`,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: key,
      renotify: true,
      requireInteraction: true, // stays until tapped, but closeOldNotifications() removes it after 10 minutes
      vibrate: [300, 150, 300, 150, 600],
      data: { url: '/' },
    });
  }
  if (changed) await kvSet('fired', fired);
}

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SET_MEDICINES') {
    e.waitUntil(kvSet('medicines', e.data.medicines || []).then(checkReminders));
  }
});

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'caresync-reminders') e.waitUntil(checkReminders());
});

setInterval(checkReminders, 20000);

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});