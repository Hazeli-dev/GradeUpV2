import { supabase } from "@/lib/supabase";

/**
 * Meminta XP game ke server lewat RPC award_game_xp_secure.
 * Jumlah XP dihitung server (termasuk batas 100 XP/hari/game);
 * client hanya mengirim nama game, skor akhir, dan tingkat kesulitan.
 * Mengembalikan XP yang benar-benar diberikan (0 bila batas harian
 * sudah penuh atau permintaan gagal). Kegagalan ditangani diam-diam
 * agar permainan tidak pernah terganggu.
 */
export async function awardGameXp(
  game: "matematika-kilat" | "teka-teki-silang",
  score: number,
  difficulty?: string
): Promise<number> {
  try {
    const { data, error } = await supabase.rpc("award_game_xp_secure", {
      p_game: game,
      p_score: Math.max(0, Math.floor(score)),
      p_difficulty: difficulty ?? null,
    });

    if (error) throw error;

    const awarded = Number(data ?? 0);
    return Number.isFinite(awarded) && awarded > 0 ? awarded : 0;
  } catch (err) {
    console.error("Gagal meminta XP game:", err);
    return 0;
  }
}
