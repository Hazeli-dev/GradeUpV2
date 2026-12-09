import { lazy, type ComponentType } from "react";

/**
 * Pengaman chunk basi setelah deploy baru.
 *
 * Tab/aplikasi PWA yang terbuka lama masih memegang nama chunk versi
 * lama. Setelah deploy, chunk itu sudah tidak ada di server (404),
 * sehingga dynamic import gagal. Kegagalan itu TIDAK selalu menjadi
 * unhandledrejection/vite:preloadError: React.lazy menangkapnya dan
 * melemparnya ke ErrorBoundary, yang menampilkan layar
 * "Terjadi Kesalahan Aplikasi" ke user (bug logout -> klik logo ->
 * beranda, 10 Des 2026: bagian lazy beranda gagal dimuat).
 *
 * Perbaikannya di sumbernya: setiap lazy import yang gagal karena
 * chunk basi memuat ulang halaman sekali untuk mengambil versi baru,
 * dan selama menunggu muat ulang Suspense tetap menampilkan fallback
 * (bukan layar error). Penanda waktu di sessionStorage mencegah loop
 * bila versi baru pun gagal; dalam kasus itu error diteruskan ke
 * ErrorBoundary seperti biasa.
 */
const CHUNK_RELOAD_KEY = "gradeup-chunk-reload-at";
const CHUNK_RELOAD_WINDOW_MS = 30_000;

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : String(error ?? "");
  return /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|chunkloaderror|loading chunk \d+ failed/i.test(
    message,
  );
}

/**
 * Muat ulang sekali untuk mengambil versi baru.
 * Mengembalikan true bila muat ulang dilakukan, false bila baru saja
 * dilakukan (anti-loop) sehingga pemanggil harus meneruskan error.
 */
export function reloadOnceForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
    if (Date.now() - last < CHUNK_RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    /* sessionStorage tidak tersedia: tetap muat ulang sekali ini */
  }
  window.location.reload();
  return true;
}

/**
 * Pengganti React.lazy: kegagalan chunk basi memicu muat ulang versi
 * baru sekali, bukan layar error. Error lain diteruskan apa adanya.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- sama seperti tanda tangan React.lazy
export function lazyWithReload<T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await load();
    } catch (error) {
      if (isChunkLoadError(error) && reloadOnceForNewVersion()) {
        // Halaman sedang dimuat ulang; jangan pernah selesaikan promise
        // ini agar Suspense tetap menampilkan fallback, bukan error.
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
