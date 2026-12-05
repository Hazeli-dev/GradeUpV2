import { supabase } from "@/lib/supabase";

/**
 * Meminta server memeriksa dan membuka badge untuk pengguna yang sedang login.
 * User ID tidak dikirim dari client agar pengguna tidak dapat memilih akun target.
 */
export async function checkAndUnlockAchievements() {
  try {
    const { error } = await supabase.rpc("check_and_unlock_achievements");

    if (error) throw error;
  } catch (err) {
    console.error("Gagal memeriksa pencapaian:", err);
  }
}
