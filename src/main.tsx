import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

/**
 * Pengaman tab lama: setelah deploy baru, tab yang terbuka lama bisa
 * gagal memuat chunk lama (404). Muat ulang sekali agar mendapat
 * versi baru; penanda waktu di sessionStorage mencegah loop.
 */
const CHUNK_RELOAD_KEY = "gradeup-chunk-reload-at";
function reloadOnceForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
    if (Date.now() - last < 30_000) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    /* sessionStorage tidak tersedia: tetap muat ulang sekali ini */
  }
  window.location.reload();
}
function isChunkLoadError(message: string) {
  return /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|chunkloaderror|loading chunk \d+ failed/i.test(
    message,
  );
}
window.addEventListener("vite:preloadError", reloadOnceForNewVersion);
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason as { message?: string } | undefined;
  if (isChunkLoadError(String(reason?.message ?? event.reason ?? ""))) {
    reloadOnceForNewVersion();
  }
});
window.addEventListener("error", (event) => {
  if (isChunkLoadError(String(event.message ?? ""))) {
    reloadOnceForNewVersion();
  }
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

/**
 * Service worker PWA (hanya production): cache aset ber-hash + ikon,
 * navigasi network-first dengan fallback offline. HTML/API/data siswa
 * tidak di-cache. Bila versi baru mengambil alih tab yang sudah punya
 * controller, muat ulang sekali agar tidak basi (penanda anti-loop).
 */
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* PWA opsional: kegagalan daftar tidak mengganggu aplikasi */
    });
  });
}
