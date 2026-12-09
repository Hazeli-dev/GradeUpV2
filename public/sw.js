// Service worker GradeUp — strategi aman:
// - TIDAK meng-cache HTML aplikasi, API Supabase, atau data siswa.
// - Navigasi: network-first (selalu versi terbaru), fallback halaman
//   offline statis bila jaringan gagal.
// - Aset ber-hash /assets/* dan ikon: cache-first (nama berkas berubah
//   tiap deploy untuk aset, ikon tetap).
// - Permintaan lain (termasuk lintas origin): langsung ke jaringan.
const VERSION = "gradeup-v1";
const STATIC_CACHE = `${VERSION}-static`;
const ASSET_CACHE = `${VERSION}-assets`;
const PRECACHE = [
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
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
  const isIcon = url.pathname.startsWith("/icons/");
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
