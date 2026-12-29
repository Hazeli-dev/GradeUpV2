// ============================================================
// Pesan error untuk mata siswa.
//
// Prinsip: siswa hanya melihat kalimat sopan berbahasa
// Indonesia + jalan keluar. Detail mentah (PostgREST, RLS,
// JWT, "Failed to fetch", kode PGRST, nama tabel/kolom)
// tidak pernah tampil di layar; detailnya cukup ke
// console.error untuk keperluan pemeriksaan.
//
// Pesan internal yang memang ditulis untuk siswa (Bahasa
// Indonesia, tanpa istilah teknis) diteruskan apa adanya,
// mis. pesan RPC "Kode bonus sudah pernah ditukar." atau
// "Sesi login tidak ditemukan. Silakan login kembali."
// ============================================================

const PESAN_UMUM =
  "Terjadi kendala. Coba lagi sebentar lagi, ya. Bila masih gagal, hubungi admin GradeUp lewat tombol Bantuan.";

/** Ambil teks pesan dari berbagai bentuk error. */
function teksError(error: unknown): string {
  if (typeof error === "string") return error.trim();
  if (error instanceof Error) return error.message.trim();
  if (
    error !== null &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return ((error as { message: string }).message || "").trim();
  }
  return "";
}

function kodeError(error: unknown): string {
  if (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return "";
}

/** Istilah teknis / bahasa Inggris mentah yang tidak boleh tampil. */
const TEKNIS =
  /\b(PGRST\d*|JWT|RLS|row-level|postgres|postgrest|supabase|schema cache|relation|column|constraint|violates|duplicate key|permission denied|invalid input|syntax error|failed to fetch|networkerror|typeerror|syntaxerror|referenceerror|chunkloaderror|dynamically imported|edge function|non-2xx|unauthorized|forbidden|not found|does not exist|already exists|invalid login|invalid email|weak password|rate limit|too many requests|refresh token|access token|session (expired|missing)|user not found|email not confirmed|already registered|password should|unable to validate|fetch failed|load failed|aborted|timeout of|econn|enotfound|database|tabel|kolom|query|rpc|sql)\b/i;

/** Penanda kalimat Bahasa Indonesia yang ditulis untuk siswa. */
const INDONESIA =
  /\b(terjadi|kesalahan|kendala|gagal|tidak|belum|sudah|silakan|maaf|periksa|pastikan|kata sandi|premium|paket|soal|materi|kursus|jadwal|pembayaran|kode|email|akun|kelas|latihan|tryout|berhasil|terdaftar|kedaluwarsa|berakhir|aktif|hubungi|coba lagi|terlalu|wajib|harus|hanya|untuk|kamu|anda)\b/i;

function fallbackAman(fallback?: string): string {
  const teks = (fallback || "").trim();
  if (!teks || TEKNIS.test(teks)) return PESAN_UMUM;
  return teks;
}

/**
 * Ubah error apa pun menjadi kalimat yang aman ditampilkan ke
 * siswa/publik. `fallback` adalah kalimat khusus permukaan
 * itu, mis. "Gagal memuat detail kursus. Silakan coba lagi."
 */
export function pesanErrorSiswa(
  error: unknown,
  fallback?: string
): string {
  const pesan = teksError(error);
  const kode = kodeError(error);
  const cadangan = fallbackAman(fallback);

  // Detail mentah hanya untuk pemeriksaan di konsol.
  if (pesan && pesan !== cadangan) {
    console.error("[GradeUp] Error:", error);
  }

  if (!pesan) return cadangan;

  const rendah = pesan.toLowerCase();

  // Koneksi / jaringan / waktu habis.
  if (
    /failed to fetch|network|load failed|fetch failed|timeout|timed out|aborted|econn|enotfound|offline|terlalu lama/.test(
      rendah
    )
  ) {
    return "Koneksi internetmu sepertinya terputus atau lambat. Periksa koneksimu, lalu coba lagi.";
  }

  // Sesi berakhir / token tidak berlaku.
  if (
    /jwt|refresh token|access token|session (expired|missing|not found)|auth session|token.*(expired|invalid)|sesi.*(berakhir|kedaluwarsa)/.test(
      rendah
    )
  ) {
    return "Sesi masukmu sudah berakhir. Silakan masuk lagi untuk melanjutkan.";
  }

  // Terlalu sering mencoba.
  if (/rate limit|too many requests|for security purposes/.test(rendah)) {
    return "Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.";
  }

  // Baris tidak terbaca (RLS menyembunyikan / memang tidak ada):
  // kalimat permukaan yang tahu konteksnya (terkunci Premium,
  // kelas lain, tautan lama) yang berbicara.
  if (
    kode === "PGRST116" ||
    /pgrst116|no rows|0 rows|multiple \(or no\) rows/.test(rendah)
  ) {
    return cadangan;
  }

  // Pesan internal Bahasa Indonesia tanpa istilah teknis:
  // memang ditulis untuk siswa, teruskan apa adanya.
  if (
    pesan.length <= 240 &&
    !TEKNIS.test(pesan) &&
    INDONESIA.test(pesan)
  ) {
    return pesan;
  }

  return cadangan;
}

/** Label status transaksi untuk siswa (bukan nilai mentah server). */
export function labelStatusPembayaran(status: unknown): string {
  switch (String(status ?? "").trim().toLowerCase()) {
    case "success":
    case "settlement":
    case "paid":
      return "Berhasil";
    case "pending":
    case "unpaid":
      return "Menunggu pembayaran";
    case "failed":
    case "failure":
    case "deny":
      return "Gagal";
    case "expire":
    case "expired":
      return "Kedaluwarsa";
    case "cancel":
    case "cancelled":
    case "canceled":
      return "Dibatalkan";
    case "refund":
    case "refunded":
      return "Dana dikembalikan";
    default:
      return "Sedang diperiksa";
  }
}
