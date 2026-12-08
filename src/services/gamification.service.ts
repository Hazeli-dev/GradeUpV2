import { supabase } from "@/lib/supabase";

/**
 * Streak belajar & papan peringkat musim.
 * Semua perhitungan dilakukan server (RPC); client hanya menampilkan.
 * Kegagalan ditangani diam-diam (null) agar halaman tidak rusak,
 * termasuk sebelum SQL fitur ini diterapkan di database.
 */

export interface LearningStreak {
  currentStreak: number;
  longestStreak: number;
  todayDone: boolean;
  /** 7 hari terakhir, urut 6 hari lalu sampai hari ini. */
  last7Days: boolean[];
}

export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  avatarUrl: string | null;
  totalXp: number;
  level: number;
  isMe: boolean;
}

export interface Leaderboard {
  seasonName: string | null;
  resetAt: string | null;
  entries: LeaderboardEntry[];
  me: { rank: number; totalXp: number } | null;
}

function toNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export async function fetchLearningStreak(): Promise<LearningStreak | null> {
  try {
    const { data, error } = await supabase.rpc("get_learning_streak");
    if (error) throw error;
    if (!data || typeof data !== "object") return null;

    const row = data as Record<string, unknown>;
    const last7 = Array.isArray(row.last_7_days)
      ? row.last_7_days.map((v) => v === true)
      : [];

    return {
      currentStreak: toNumber(row.current_streak),
      longestStreak: toNumber(row.longest_streak),
      todayDone: row.today_done === true,
      last7Days:
        last7.length === 7 ? last7 : Array(7).fill(false),
    };
  } catch (err) {
    console.error("Gagal mengambil streak belajar:", err);
    return null;
  }
}

export async function fetchLeaderboard(
  limit = 50
): Promise<Leaderboard | null> {
  try {
    const { data, error } = await supabase.rpc("get_leaderboard", {
      p_limit: limit,
    });
    if (error) throw error;
    if (!data || typeof data !== "object") return null;

    const row = data as Record<string, unknown>;
    const rawEntries = Array.isArray(row.entries) ? row.entries : [];
    const rawMe =
      row.me && typeof row.me === "object"
        ? (row.me as Record<string, unknown>)
        : null;

    return {
      seasonName:
        typeof row.season_name === "string" && row.season_name
          ? row.season_name
          : null,
      resetAt:
        typeof row.reset_at === "string" && row.reset_at
          ? row.reset_at
          : null,
      entries: rawEntries.map((item) => {
        const e = item as Record<string, unknown>;
        return {
          rank: toNumber(e.rank),
          displayName:
            typeof e.display_name === "string" && e.display_name
              ? e.display_name
              : "Siswa GradeUp",
          avatarUrl:
            typeof e.avatar_url === "string" && e.avatar_url
              ? e.avatar_url
              : null,
          totalXp: toNumber(e.total_xp),
          level: Math.max(1, toNumber(e.level)),
          isMe: e.is_me === true,
        };
      }),
      me: rawMe
        ? { rank: toNumber(rawMe.rank), totalXp: toNumber(rawMe.total_xp) }
        : null,
    };
  } catch (err) {
    console.error("Gagal mengambil papan peringkat:", err);
    return null;
  }
}
