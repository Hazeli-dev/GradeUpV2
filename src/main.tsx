import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import {
  isChunkLoadError,
  reloadOnceForNewVersion,
} from "./lib/chunk-reload";

/**
 * Pengaman tab lama: setelah deploy baru, tab yang terbuka lama bisa
 * gagal memuat chunk lama (404). Muat ulang sekali agar mendapat
 * versi baru; penanda waktu di sessionStorage mencegah loop.
 * Kegagalan lewat React.lazy ditangani lazyWithReload di
 * @/lib/chunk-reload karena tidak menjadi unhandledrejection.
 */
window.addEventListener("vite:preloadError", () => {
  reloadOnceForNewVersion();
});
window.addEventListener("unhandledrejection", (event) => {
  if (isChunkLoadError(event.reason)) {
    reloadOnceForNewVersion();
  }
});
window.addEventListener("error", (event) => {
  if (isChunkLoadError(event.message ?? event.error)) {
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
