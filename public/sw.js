/* Celebr8Lyfe service worker.
 *
 * 1. Offline cache: each screen's last good page, the app's code and the photos, so a screen opens or reloads with
 *    no connection and shows what it last had (with the "No connection" bar) instead of the browser's error page.
 * 2. Held taps: a staff or table tap (a Next.js server action) made with no connection is kept here. If the screen
 *    stays open, Next.js resends it itself once the connection is back. If the screen was reloaded or closed
 *    meanwhile, this worker resends it when the connection returns. The kiosk's taps are never held: a kiosk order
 *    must not reach the bar after its guest has walked away.
 * 3. Web push: waiter alerts arrive as notifications, even with the app closed or the iPad locked.
 *
 * Bump VERSION to drop old caches after a change to what is cached.
 */
const VERSION = "v2";
const STATIC = `c8-static-${VERSION}`; // /_next/static: content-hashed, never changes
const PAGES = `c8-pages-${VERSION}`; // the last good copy of each screen
const MEDIA = `c8-media-${VERSION}`; // photos, icons and manifests
const KEEP = [STATIC, PAGES, MEDIA];
const OFFLINE_URL = "/offline.html";
const MEDIA_LIMIT = 300;
const HOLD_FOR_MS = 24 * 60 * 60 * 1000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(MEDIA)
      .then((c) => c.addAll([OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith("c8-") && !KEEP.includes(key)) await caches.delete(key);
      await self.clients.claim();
      await flushHeld();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method === "POST" && url.origin === self.location.origin && req.headers.has("next-action")) {
    event.respondWith(sendAction(event));
    return;
  }
  if (req.method !== "GET") return;

  if (url.origin !== self.location.origin) {
    if (req.destination === "image") event.respondWith(staleWhileRevalidate(req, MEDIA)); // menu photos
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;
  // Next.js data requests (RSC) are always live; Next keeps its own copy for soft navigation.
  if (req.headers.get("rsc") || url.searchParams.has("_rsc")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(req, STATIC));
  } else if (req.mode === "navigate") {
    event.respondWith(networkFirstPage(req));
  } else if (req.destination === "image" || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/manifests/") || url.pathname.startsWith("/_next/image")) {
    event.respondWith(staleWhileRevalidate(req, MEDIA));
  }
});

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const fresh = fetch(req)
    .then(async (res) => {
      if (res.ok || res.type === "opaque") {
        await cache.put(req, res.clone());
        trim(cache, MEDIA_LIMIT);
      }
      return res;
    })
    .catch(() => hit || Response.error());
  return hit || fresh;
}

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

/** Screens: always the live page when online; the last good copy when not; a plain offline page as a last resort. */
async function networkFirstPage(req) {
  const key = new URL(req.url);
  key.search = "";
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(key.href, res.clone());
    return res;
  } catch {
    return (await cache.match(key.href)) || (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

// ── Held taps ───────────────────────────────────────────────────────────────

async function sendAction(event) {
  const req = event.request;
  const body = await req.clone().arrayBuffer();
  const headers = [...req.headers.entries()];
  const key = await fingerprint(req.url, headers, body);
  const clientId = event.clientId || event.resultingClientId || "";
  try {
    const res = await fetch(req);
    await dropHeld((h) => h.clientId === clientId && h.key === key); // a held tap that Next resent itself
    return res;
  } catch (err) {
    if (body.byteLength < 200_000 && (await holdable(clientId))) {
      await addHeld({ key, clientId, url: req.url, headers, body, at: Date.now() });
    }
    throw err; // Next.js sees the failure and keeps the tap pending on screen
  }
}

/** Only screens where a late tap is still right: the waiter, the bar and kitchen, and a guest's table. */
async function holdable(clientId) {
  const client = clientId ? await self.clients.get(clientId) : null;
  if (!client) return false;
  const path = new URL(client.url).pathname;
  return path.startsWith("/waiter") || path.startsWith("/station/") || path.startsWith("/t/");
}

let flushing = false;
/** Resends taps whose screen has since been reloaded or closed. Taps from a screen still open are left to Next.js. */
async function flushHeld() {
  if (flushing) return;
  flushing = true;
  try {
    const open = new Set((await self.clients.matchAll({ includeUncontrolled: true })).map((c) => c.id));
    for (const h of (await allHeld()).sort((a, b) => a.at - b.at)) {
      if (Date.now() - h.at > HOLD_FOR_MS) {
        await deleteHeld(h.id);
        continue;
      }
      if (open.has(h.clientId)) continue;
      try {
        await fetch(h.url, { method: "POST", headers: h.headers, body: h.body, credentials: "same-origin" });
        await deleteHeld(h.id); // sent; whatever the server answered, it's done
      } catch {
        break; // still offline: try again later
      }
    }
  } finally {
    flushing = false;
  }
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "flush") event.waitUntil(flushHeld());
});
self.addEventListener("sync", (event) => {
  if (event.tag === "c8-held") event.waitUntil(flushHeld());
});

async function fingerprint(url, headers, body) {
  const action = (headers.find(([k]) => k === "next-action") || [])[1] || "";
  const bytes = new Uint8Array([...new TextEncoder().encode(`${url}|${action}|`), ...new Uint8Array(body)]);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// A tiny IndexedDB store for held taps.
function db() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("c8-held", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("taps", { keyPath: "id", autoIncrement: true });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction("taps", mode);
    const result = fn(t.objectStore("taps"));
    t.oncomplete = () => resolve(result && "result" in result ? result.result : undefined);
    t.onerror = () => reject(t.error);
  });
}
const allHeld = () => tx("readonly", (s) => s.getAll());
const deleteHeld = (id) => tx("readwrite", (s) => s.delete(id));
async function addHeld(entry) {
  const existing = await allHeld();
  if (existing.some((h) => h.clientId === entry.clientId && h.key === entry.key)) return; // Next retried while still offline
  await tx("readwrite", (s) => s.add(entry));
  if (self.registration.sync) self.registration.sync.register("c8-held").catch(() => {});
}
async function dropHeld(match) {
  for (const h of await allHeld()) if (match(h)) await deleteHeld(h.id);
}

// ── Web push (waiter alerts) ────────────────────────────────────────────────

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "No. 8 Reserve", {
      body: data.body || "",
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      vibrate: [120, 80, 120],
      data: { url: data.url || "/waiter" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/waiter", self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).pathname === target.pathname);
      if (open) return open.focus();
      return self.clients.openWindow(target.href);
    })(),
  );
});
