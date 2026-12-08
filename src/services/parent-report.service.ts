import { supabase } from "@/lib/supabase";

/**
 * Laporan orang tua lewat tautan aman.
 * Siswa membuat token acak panjang; orang tua membuka
 * /laporan/<token> tanpa login dan hanya melihat ringkasan belajar.
 * Token bisa diganti/dimatikan kapan saja oleh siswa.
 */

export interface ParentReportExam {
  title: string;
  score: number | null;
  createdAt: string | null;
}

export interface ParentReport {
  displayName: string;
  avatarUrl: string | null;
  level: number;
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  lessonsCompletedTotal: number;
  lessonsCompleted7d: number;
  examsCompleted7d: number;
  examAverage7d: number | null;
  recentExams: ParentReportExam[];
  badges: string[];
  lastActivityAt: string | null;
}

function toNumber(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Ambil laporan untuk halaman publik; null bila token tidak valid. */
export async function fetchParentReport(
  token: string
): Promise<ParentReport | null> {
  try {
    const { data, error } = await supabase.rpc("get_parent_report", {
      p_token: token,
    });
    if (error) throw error;
    if (!data || typeof data !== "object") return null;

    const row = data as Record<string, unknown>;
    const rawExams = Array.isArray(row.recent_exams) ? row.recent_exams : [];
    const rawBadges = Array.isArray(row.badges) ? row.badges : [];

    return {
      displayName:
        typeof row.display_name === "string" && row.display_name
          ? row.display_name
          : "Siswa GradeUp",
      avatarUrl:
        typeof row.avatar_url === "string" ? row.avatar_url : null,
      level: Math.max(1, toNumber(row.level)),
      totalXp: toNumber(row.total_xp),
      currentStreak: toNumber(row.current_streak),
      longestStreak: toNumber(row.longest_streak),
      lessonsCompletedTotal: toNumber(row.lessons_completed_total),
      lessonsCompleted7d: toNumber(row.lessons_completed_7d),
      examsCompleted7d: toNumber(row.exams_completed_7d),
      examAverage7d:
        row.exam_average_7d === null || row.exam_average_7d === undefined
          ? null
          : toNumber(row.exam_average_7d),
      recentExams: rawExams
        .filter(
          (item): item is Record<string, unknown> =>
            !!item && typeof item === "object"
        )
        .map((item) => ({
          title:
            typeof item.title === "string" && item.title
              ? item.title
              : "Ujian",
          score:
            item.score === null || item.score === undefined
              ? null
              : toNumber(item.score),
          createdAt:
            typeof item.created_at === "string" ? item.created_at : null,
        })),
      badges: rawBadges.filter(
        (badge): badge is string =>
          typeof badge === "string" && badge.length > 0
      ),
      lastActivityAt:
        typeof row.last_activity_at === "string"
          ? row.last_activity_at
          : null,
    };
  } catch (err) {
    console.error("Gagal mengambil laporan orang tua:", err);
    return null;
  }
}

/** Token acak 48 karakter heksadesimal dari crypto.getRandomValues. */
function generateToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

/** Tautan aktif milik siswa yang sedang login, bila ada. */
export async function fetchMyReportToken(): Promise<string | null> {
  const { data, error } = await supabase
    .from("parent_report_links")
    .select("token")
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data?.token ?? null;
}

/**
 * Buat tautan baru. Tautan aktif lama dicabut dulu, jadi tombol ini
 * juga berfungsi sebagai "Ganti Tautan".
 */
export async function createReportLink(): Promise<string> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Silakan login terlebih dahulu.");

  const { error: revokeError } = await supabase
    .from("parent_report_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("revoked_at", null);
  if (revokeError) throw revokeError;

  const token = generateToken();
  const { error: insertError } = await supabase
    .from("parent_report_links")
    .insert({ user_id: user.id, token });
  if (insertError) throw insertError;

  return token;
}

/** Matikan semua tautan aktif milik siswa yang sedang login. */
export async function revokeReportLinks(): Promise<void> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Silakan login terlebih dahulu.");

  const { error } = await supabase
    .from("parent_report_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("revoked_at", null);
  if (error) throw error;
}

export function reportUrl(token: string): string {
  return `https://www.gradeup.web.id/laporan/${token}`;
}
