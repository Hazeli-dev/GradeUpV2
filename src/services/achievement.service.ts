import { supabase } from "@/lib/supabase";

/**
 * Meminta server memeriksa dan membuka badge untuk pengguna yang sedang login.
 * User ID tidak dikirim dari client agar pengguna tidak dapat memilih akun target.
 * Mengembalikan jumlah badge yang BARU terbuka (0 bila tidak ada / gagal),
 * supaya pemanggil bisa menampilkan ucapan hanya saat ada badge baru.
 * Kegagalan ditangani diam-diam: halaman tetap tampil normal.
 */
export async function checkAndUnlockAchievements(): Promise<number> {
  try {
    const { data, error } = await supabase.rpc(
      "check_and_unlock_achievements"
    );

    if (error) throw error;

    const unlocked = Number(data ?? 0);
    return Number.isFinite(unlocked) && unlocked > 0 ? unlocked : 0;
  } catch (err) {
    console.error("Gagal memeriksa pencapaian:", err);
    return 0;
  }
}
