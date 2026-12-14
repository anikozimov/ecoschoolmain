/* ECO SCHOOL service worker — telefonda ilova kabi ochilishi va tez yuklanishi uchun.
 * Faqat shu saytning statik fayllari keshlanadi. Supabase (ma'lumotlar) hech qachon keshlanmaydi. */
const VERSION = "eco-v1";
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const PRECACHE = ["/offline.html", "/icon-192.png", "/eco-logo.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trimPages() {
  const c = await caches.open(PAGES);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - 30))) await c.delete(k);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase va boshqa saytlar — tegmaymiz
  if (url.pathname.startsWith("/admin")) return;   // Admin panel — har doim tarmoqdan

  // Sahifalar: avval tarmoq (doim yangi versiya), internet bo'lmasa — keshdagi nusxa
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            const key = url.origin + url.pathname; // ?parametr (masalan, ota-ona tokeni) keshga yozilmaydi
            caches.open(PAGES).then((c) => c.put(key, copy)).then(trimPages);
          }
          return res;
        })
        .catch(async () => (await caches.match(url.origin + url.pathname)) || (await caches.match("/offline.html")))
    );
    return;
  }

  // Next.js fayllari nomida xesh bor — o'zgarmaydi, keshdan beriladi
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  // Rasm va shriftlar: keshdan darhol, fonda yangilanadi
  if (/\.(png|jpe?g|webp|svg|ico|woff2?)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      })
    );
  }
});
