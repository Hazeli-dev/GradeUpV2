// Service worker GradeUp — strategi aman:
// - TIDAK meng-cache HTML aplikasi, API Supabase, atau data siswa.
// - Navigasi: network-first (selalu versi terbaru), fallback halaman
//   offline statis bila jaringan gagal.
// - Aset ber-hash /assets/* dan ikon: cache-first (nama berkas berubah
//   tiap deploy untuk aset, ikon tetap).
// - Permintaan lain (termasuk lintas origin): langsung ke jaringan.
const VERSION = "gradeup-v6";
const STATIC_CACHE = `${VERSION}-static`;
const ASSET_CACHE = `${VERSION}-assets`;
const PRECACHE = [
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192-v2.png",
  "/icons/icon-512-v2.png",
  "/icons/icon-maskable-512-v2.png",
  "/icons/apple-touch-icon-v2.png",
  "/icons/badge-96-v1.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(async () => {
        // Batasi cache aset: chunk lama deploy sebelumnya jangan
        // menumpuk selamanya di penyimpanan HP kecil.
        const cache = await caches.open(ASSET_CACHE);
        const keys = await cache.keys();
        const MAX_ASSETS = 80;
        await Promise.all(
          keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((k) => cache.delete(k)),
        );
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Lintas origin (Supabase, font, Duitku): jangan disentuh.
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match("/offline.html", { ignoreSearch: true }),
      ),
    );
    return;
  }

  const isHashedAsset = url.pathname.startsWith("/assets/");
  const isIcon =
    url.pathname.startsWith("/icons/") || url.pathname.startsWith("/avatars/");
  if (isHashedAsset || isIcon) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches
                .open(isHashedAsset ? ASSET_CACHE : STATIC_CACHE)
                .then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
  // Selain itu: jaringan langsung, tanpa cache.
});

// Notifikasi push: tampilkan payload, klik membuka halaman terkait.
self.addEventListener("push", (event) => {
  // SELALU tampilkan notifikasi untuk setiap push, apa pun payload-nya
  // (kosong/rusak sekalipun): push tanpa notifikasi membuat Chrome
  // menampilkan notifikasi bawaan dan dapat mencabut izin. Handler ini
  // berjalan di service worker, tidak bergantung tab/aplikasi terbuka.
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    try { data = { body: event.data.text() }; } catch { data = {}; }
  }
  if (!data || typeof data !== "object") data = {};
  const title = typeof data.title === "string" && data.title ? data.title : "GradeUp";
  const body =
    typeof data.body === "string" && data.body
      ? data.body
      : "Ada pengingat belajar untukmu.";
  const url = typeof data.url === "string" && data.url.startsWith("/")
    ? data.url
    : "/dashboard";
  // Tag per jenis/kejadian agar chat, pendaftaran, transaksi, dan
  // pengingat tidak saling menimpa di baki notifikasi.
  const tag =
    typeof data.tag === "string" && /^[a-z0-9-]{1,80}$/i.test(data.tag)
      ? data.tag
      : "gradeup-pengingat";
  event.waitUntil(
    self.registration
      .showNotification(title, {
        body,
        icon: "/icons/icon-192-v2.png",
        // Badge WAJIB monokrom transparan: Android hanya memakai
        // alpha-nya, ikon berwarna tampil sebagai kotak polos.
        badge: "/icons/badge-96-v1.png",
        tag,
        renotify: true,
        data: { url },
      })
      .catch(() =>
        self.registration.showNotification("GradeUp", {
          body: "Ada pengingat belajar untukmu.",
          icon: "/icons/icon-192-v2.png",
          badge: "/icons/badge-96-v1.png",
          data: { url: "/dashboard" },
        }),
      ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/dashboard";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return clients.openWindow(url);
    }),
  );
});
