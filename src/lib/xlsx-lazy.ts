import {
  isChunkLoadError,
  reloadOnceForNewVersion,
} from "./chunk-reload";

/**
 * SheetJS (xlsx) adalah chunk terbesar aplikasi (±493 kB,
 * gzip ±161 kB pada build production 10 Des 2026) tetapi hanya
 * dipakai saat admin benar-benar mengunduh template, mengimpor,
 * atau mengekspor Excel. Memuatnya secara dinamis membuat daftar
 * bank soal / paket ujian / kursus / kategori tidak lagi
 * mengunduhnya di awal.
 *
 * Chunk basi setelah deploy ditangani sama seperti lazyWithReload:
 * muat ulang sekali untuk versi baru, bukan error ke admin.
 */
export async function loadXlsx(): Promise<typeof import("xlsx")> {
  try {
    return await import("xlsx");
  } catch (error) {
    if (isChunkLoadError(error) && reloadOnceForNewVersion()) {
      return new Promise<typeof import("xlsx")>(() => {});
    }
    throw error;
  }
}
