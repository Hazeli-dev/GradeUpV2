import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Trophy,
  Zap,
  Lock,
  Medal,
  Sparkles,
  Award,
  CheckCircle2,
  ArrowRight,
  BookOpen,
  Target,
  Flame,
  RefreshCw,
  AlertCircle,
  Star,
  CalendarDays,
  Crown,
  Gift,
  Snowflake,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/shared/states";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { checkAndUnlockAchievements } from "@/services/achievement.service";
import { cn } from "@/lib/utils";

/* =========================================================
   TYPES
   Halaman ini hanya menampilkan badge ASLI dari database
   (tabel badges + student_achievements) dan progres nyata
   dari RPC get_my_achievement_progress — sumber hitungan
   yang sama dengan check_and_unlock_achievements.
   Badge tingkatan buatan klien dari kolom lama
   total_articles_read/total_exams_passed sudah dihapus
   karena kolom itu tidak pernah ditulis kode mana pun.
========================================================= */

type Rarity = "common" | "rare" | "epic" | "legendary";

interface BadgeRow {
  id: string;
  title: string;
  description: string;
  icon_name: string;
  category: string;
  rarity: string;
  xp_reward: number;
  required_value: number;
  /** Kolom badge musiman; mungkin belum ada sebelum SQL diterapkan. */
  is_seasonal?: boolean | null;
}

interface SeasonalBadgeRow extends BadgeRow {
  requirement_type: "lessons" | "exams" | "streak";
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  is_unlocked: boolean;
  earned_at: string | null;
  current: number;
  status: "active" | "upcoming" | "ended" | "unlocked";
}

interface BadgeItem extends BadgeRow {
  rarityKey: Rarity;
  isUnlocked: boolean;
  earnedAt: string | null;
  /** Progres nyata menuju syarat; null bila belum bisa dipastikan. */
  current: number | null;
  target: number;
  progressLabel: string | null;
  isSeasonal: boolean;
  periodLabel: string | null;
  seasonalStatus: SeasonalBadgeRow["status"] | null;
}

interface AchievementProgress {
  completed_lessons: number;
  completed_exams: number;
  best_score: number | null;
}

interface ProfileSummary {
  total_xp: number;
  level: number;
}

/* =========================================================
   THEME
========================================================= */

const RARITY_THEME: Record<
  Rarity,
  { label: string; badge: string; iconBox: string; icon: string }
> = {
  common: {
    label: "Common",
    badge:
      "border-slate-500/25 bg-slate-500/10 text-slate-600 dark:text-slate-400",
    iconBox: "border-slate-500/30 bg-slate-500/10",
    icon: "text-slate-500 dark:text-slate-400",
  },
  rare: {
    label: "Rare",
    badge:
      "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
    iconBox: "border-blue-500/40 bg-blue-500/10",
    icon: "text-blue-500",
  },
  epic: {
    label: "Epic",
    badge:
      "border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400",
    iconBox: "border-purple-500/40 bg-purple-500/10",
    icon: "text-purple-500",
  },
  legendary: {
    label: "Legendary",
    badge:
      "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400",
    iconBox: "border-amber-500/50 bg-amber-500/15",
    icon: "text-amber-500",
  },
};

const headingText = "text-slate-950 dark:text-white";
const mutedText = "text-slate-600 dark:text-slate-300";
const cardSurface =
  "border border-emerald-100 bg-white/90 backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/85";
const progressBar =
  "[&>div]:bg-gradient-to-r [&>div]:from-teal-600 [&>div]:to-emerald-400";

function rarityKey(value: string): Rarity {
  return value === "rare" || value === "epic" || value === "legendary"
    ? value
    : "common";
}

function BadgeIcon({
  iconName,
  className,
}: {
  iconName: string;
  className?: string;
}) {
  if (iconName === "book-open") return <BookOpen className={className} />;
  if (iconName === "zap") return <Zap className={className} />;
  if (iconName === "medal") return <Medal className={className} />;
  if (iconName === "award") return <Award className={className} />;
  if (iconName === "flame") return <Flame className={className} />;
  if (iconName === "star") return <Star className={className} />;
  if (iconName === "calendar")
    return <CalendarDays className={className} />;
  if (iconName === "sparkles") return <Sparkles className={className} />;
  if (iconName === "target") return <Target className={className} />;
  if (iconName === "crown") return <Crown className={className} />;
  if (iconName === "gift") return <Gift className={className} />;
  if (iconName === "snowflake") return <Snowflake className={className} />;
  return <Trophy className={className} />;
}

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function formatPeriod(startsAt: string, endsAt: string): string {
  const start = formatDate(startsAt);
  const end = formatDate(endsAt);
  if (!start || !end) return "";
  return start === end ? start : `${start} – ${end}`;
}

function seasonalProgressLabel(badge: SeasonalBadgeRow): string {
  const target = Math.max(1, Number(badge.required_value ?? 1));
  const current = Math.min(Number(badge.current ?? 0), target);
  if (badge.requirement_type === "lessons")
    return `${current} dari ${target} materi selesai dalam periode ini`;
  if (badge.requirement_type === "exams")
    return `${current} dari ${target} ujian selesai dalam periode ini`;
  return `Streak terpanjang ${current} dari ${target} hari dalam periode ini`;
}

/**
 * Progres jujur per badge dari hitungan nyata yang sama dengan
 * fungsi pembuka badge di server. Badge tak dikenal tidak
 * menampilkan angka karangan.
 */
function badgeProgress(
  badge: BadgeRow,
  progress: AchievementProgress | null,
): { current: number | null; target: number; label: string | null } {
  const target = Math.max(1, Number(badge.required_value ?? 1));
  if (!progress) return { current: null, target, label: null };

  if (badge.id.startsWith("read_")) {
    const current = progress.completed_lessons;
    return {
      current,
      target,
      label: `${Math.min(current, target)} dari ${target} materi selesai`,
    };
  }
  if (badge.id === "perfect_score") {
    const current = progress.best_score;
    return {
      current,
      target: 100,
      label:
        current === null
          ? "Belum ada ujian selesai — skor terbaikmu akan tampil di sini"
          : `Skor terbaikmu ${current} dari 100`,
    };
  }
  if (badge.id.startsWith("exam_")) {
    const current = progress.completed_exams;
    return {
      current,
      target,
      label: `${Math.min(current, target)} dari ${target} ujian selesai`,
    };
  }
  return { current: null, target, label: null };
}

export default function StudentAchievementsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [streak, setStreak] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("Sesi pengguna tidak ditemukan.");

      // Periksa badge dulu supaya badge yang baru terbuka dan XP-nya
      // langsung tercermin di daftar di bawah.
      const newlyUnlocked = await checkAndUnlockAchievements();
      if (newlyUnlocked > 0) {
        toast.success(
          newlyUnlocked === 1
            ? "Selamat! Kamu membuka badge baru!"
            : `Selamat! Kamu membuka ${newlyUnlocked} badge baru!`,
        );
      }

      const [
        profileRes,
        badgesRes,
        earnedRes,
        progressRes,
        streakRes,
        seasonalRes,
      ] = await Promise.all([
          supabase
            .from("profiles")
            .select("total_xp, level")
            .eq("id", user.id)
            .maybeSingle(),
          supabase
            .from("badges")
            .select(
              "id,title,description,icon_name,category,rarity,xp_reward,required_value,is_seasonal",
            )
            .order("required_value", { ascending: true }),
          supabase
            .from("student_achievements")
            .select("badge_id,earned_at")
            .eq("user_id", user.id),
          supabase.rpc("get_my_achievement_progress"),
          supabase.rpc("get_learning_streak"),
          supabase.rpc("get_my_seasonal_badges"),
        ]);

      // Bila kolom musiman belum diterapkan di database, katalog
      // tetap dimuat dengan kolom lama (badge musiman belum tampil).
      let catalogRows = (badgesRes.data ?? []) as BadgeRow[];
      if (badgesRes.error) {
        const fallback = await supabase
          .from("badges")
          .select(
            "id,title,description,icon_name,category,rarity,xp_reward,required_value",
          )
          .order("required_value", { ascending: true });
        if (fallback.error) throw fallback.error;
        catalogRows = (fallback.data ?? []) as BadgeRow[];
      }
      if (earnedRes.error) throw earnedRes.error;

      const earnedMap = new Map<string, string | null>(
        (earnedRes.data ?? []).map((row) => [
          row.badge_id as string,
          (row.earned_at as string | null) ?? null,
        ]),
      );

      // Progres bersifat pelengkap: bila RPC belum tersedia, badge
      // tetap tampil tanpa angka progres karangan.
      const progress: AchievementProgress | null =
        !progressRes.error && progressRes.data
          ? {
              completed_lessons: Number(
                (progressRes.data as AchievementProgress)
                  .completed_lessons ?? 0,
              ),
              completed_exams: Number(
                (progressRes.data as AchievementProgress).completed_exams ??
                  0,
              ),
              best_score:
                (progressRes.data as AchievementProgress).best_score ===
                  null ||
                (progressRes.data as AchievementProgress).best_score ===
                  undefined
                  ? null
                  : Number(
                      (progressRes.data as AchievementProgress).best_score,
                    ),
            }
          : null;

      // Badge tetap dari katalog; badge musiman dari RPC khusus
      // (hanya yang aktif dalam periode + koleksi yang sudah terbuka).
      const fixedBadges: BadgeItem[] = catalogRows
        .filter((badge) => !badge.is_seasonal)
        .map((badge) => {
          const p = badgeProgress(badge, progress);
          return {
            ...badge,
            rarityKey: rarityKey(badge.rarity),
            isUnlocked: earnedMap.has(badge.id),
            earnedAt: earnedMap.get(badge.id) ?? null,
            current: p.current,
            target: p.target,
            progressLabel: p.label,
            isSeasonal: false,
            periodLabel: null,
            seasonalStatus: null,
          };
        });

      const seasonalRows: SeasonalBadgeRow[] =
        !seasonalRes.error && Array.isArray(seasonalRes.data)
          ? (seasonalRes.data as SeasonalBadgeRow[])
          : [];
      const seasonalBadges: BadgeItem[] = seasonalRows.map((badge) => ({
        ...badge,
        rarityKey: rarityKey(badge.rarity),
        isUnlocked: badge.is_unlocked,
        earnedAt: badge.earned_at,
        current: Number(badge.current ?? 0),
        target: Math.max(1, Number(badge.required_value ?? 1)),
        progressLabel: seasonalProgressLabel(badge),
        isSeasonal: true,
        periodLabel: formatPeriod(badge.starts_at, badge.ends_at),
        seasonalStatus: badge.status,
      }));

      setBadges([...seasonalBadges, ...fixedBadges]);

      setProfile(
        profileRes.data
          ? {
              total_xp: Number(profileRes.data.total_xp ?? 0),
              level: Math.max(1, Number(profileRes.data.level ?? 1)),
            }
          : null,
      );

      setStreak(
        !streakRes.error && streakRes.data
          ? Number(
              (streakRes.data as { current_streak?: number })
                .current_streak ?? 0,
            )
          : null,
      );
    } catch (error) {
      console.error("Gagal memuat pencapaian:", error);
      setErrorMessage(
        "Pencapaian belum dapat dimuat. Silakan coba muat ulang halaman.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  const unlockedCount = useMemo(
    () => badges.filter((badge) => badge.isUnlocked).length,
    [badges],
  );

  const nextTarget = useMemo(() => {
    const locked = badges.filter(
      (badge) =>
        !badge.isUnlocked &&
        (!badge.isSeasonal || badge.seasonalStatus === "active"),
    );
    if (locked.length === 0) return null;
    return [...locked].sort((a, b) => {
      const ratioA =
        a.current === null ? -1 : Math.min(a.current, a.target) / a.target;
      const ratioB =
        b.current === null ? -1 : Math.min(b.current, b.target) / b.target;
      return ratioB - ratioA;
    })[0];
  }, [badges]);

  if (loading) return <PageSkeleton />;

  // Lebar bertahap di laptop (pola TKA PR #137): HP tetap seperti
  // semula, layar lebar memanfaatkan ruang shell (maks. 1600px)
  // alih-alih sempit di tengah. Padding halaman dilepas di lg
  // karena shell sudah memberi padding kiri-kanan.
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:max-w-[1280px] lg:p-0 xl:max-w-[1440px] 2xl:max-w-[1600px]">
      <header className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700 dark:text-emerald-300">
          Student Achievement
        </p>
        <h1 className={cn("text-3xl font-black", headingText)}>
          Pencapaian Kamu
        </h1>
        <p className={cn("max-w-2xl text-sm leading-6 lg:max-w-3xl", mutedText)}>
          Badge di halaman ini adalah badge asli GradeUp — terbuka
          otomatis saat kamu menyelesaikan materi dan ujian, lengkap
          dengan hadiah XP-nya.
        </p>
      </header>

      {errorMessage ? (
        <Card className={cardSurface}>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <AlertCircle className="h-8 w-8 text-amber-500" />
            <p className={cn("text-sm", mutedText)}>{errorMessage}</p>
            <Button
              size="sm"
              onClick={() => setReloadKey((key) => key + 1)}
              className="gap-2 rounded-xl bg-teal-700 font-bold text-white hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950"
            >
              <RefreshCw className="h-4 w-4" />
              Muat Ulang
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Ringkasan nyata */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:gap-5">
            <Card className={cardSurface}>
              <CardContent className="flex items-center gap-4 py-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25">
                  <Medal className="h-6 w-6" />
                </span>
                <div>
                  <p className={cn("text-2xl font-black", headingText)}>
                    {unlockedCount}
                    <span className="text-base font-bold text-slate-500">
                      {" "}
                      / {badges.length}
                    </span>
                  </p>
                  <p className={cn("text-xs font-semibold", mutedText)}>
                    Badge terbuka
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className={cardSurface}>
              <CardContent className="flex items-center gap-4 py-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/25">
                  <Zap className="h-6 w-6" />
                </span>
                <div>
                  <p className={cn("text-2xl font-black", headingText)}>
                    {profile
                      ? profile.total_xp.toLocaleString("id-ID")
                      : "—"}
                  </p>
                  <p className={cn("text-xs font-semibold", mutedText)}>
                    XP musim ini
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className={cardSurface}>
              <CardContent className="flex items-center gap-4 py-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-lg shadow-amber-500/25">
                  <Sparkles className="h-6 w-6" />
                </span>
                <div>
                  <p className={cn("text-2xl font-black", headingText)}>
                    {profile ? `Level ${profile.level}` : "—"}
                  </p>
                  <p className={cn("text-xs font-semibold", mutedText)}>
                    Level kamu
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className={cardSurface}>
              <CardContent className="flex items-center gap-4 py-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-500 text-white shadow-lg shadow-orange-500/25">
                  <Flame className="h-6 w-6" />
                </span>
                <div>
                  <p className={cn("text-2xl font-black", headingText)}>
                    {streak === null ? "—" : `${streak} hari`}
                  </p>
                  <p className={cn("text-xs font-semibold", mutedText)}>
                    Streak belajar
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>

          {badges.length > 0 && unlockedCount === 0 && (
            <Card className="border border-emerald-200 bg-gradient-to-r from-emerald-50 via-[#fdf6e3] to-emerald-50 dark:border-emerald-900/60 dark:from-emerald-950/60 dark:via-slate-900 dark:to-emerald-950/60">
              <CardContent className="flex flex-col items-start gap-3 py-6 sm:flex-row sm:items-center lg:px-8">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25">
                  <BookOpen className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-black", headingText)}>
                    Badge pertamamu tinggal selangkah lagi!
                  </p>
                  <p className={cn("text-sm leading-6", mutedText)}>
                    Selesaikan 1 materi pelajaran untuk membuka badge
                    Langkah Pertama dan hadiah 25 XP.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => navigate("/dashboard/courses")}
                  className="gap-2 rounded-xl bg-teal-700 font-bold text-white shadow-lg shadow-teal-700/20 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950"
                >
                  Mulai Belajar
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          )}

          {nextTarget && unlockedCount > 0 && (
            <Card className={cardSurface}>
              <CardContent className="flex flex-col items-start gap-3 py-6 sm:flex-row sm:items-center lg:px-8">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25">
                  <Target className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-black", headingText)}>
                    Target berikutnya: {nextTarget.title}
                  </p>
                  <p className={cn("text-sm leading-6", mutedText)}>
                    {nextTarget.description}
                    {nextTarget.progressLabel
                      ? ` Progresmu: ${nextTarget.progressLabel}.`
                      : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    navigate(
                      nextTarget.category === "Membaca Materi"
                        ? "/dashboard/courses"
                        : "/dashboard/exams",
                    )
                  }
                  className="gap-2 rounded-xl bg-teal-700 font-bold text-white shadow-lg shadow-teal-700/20 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950"
                >
                  {nextTarget.category === "Membaca Materi"
                    ? "Baca Materi"
                    : "Kerjakan Ujian"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Daftar badge asli */}
          {badges.length === 0 ? (
            <Card className={cardSurface}>
              <CardContent className="py-10 text-center">
                <p className={cn("text-sm", mutedText)}>
                  Katalog badge belum tersedia. Silakan coba lagi nanti.
                </p>
              </CardContent>
            </Card>
          ) : (
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:gap-5 min-[1700px]:grid-cols-4">
              {/* 1 kolom HP, 2 tablet, 3 laptop, 4 hanya layar sangat
                  lebar agar kartu badge tetap terbaca. */}
              {badges.map((badge) => {
                const theme = RARITY_THEME[badge.rarityKey];
                const earnedDate = formatDate(badge.earnedAt);
                const percent =
                  badge.current === null
                    ? null
                    : Math.min(
                        100,
                        Math.round(
                          (Math.min(badge.current, badge.target) /
                            badge.target) *
                            100,
                        ),
                      );
                return (
                  <Card
                    key={badge.id}
                    className={cn(
                      cardSurface,
                      !badge.isUnlocked && "opacity-90",
                    )}
                  >
                    <CardContent className="space-y-4 py-6">
                      <div className="flex items-start gap-4">
                        <span
                          className={cn(
                            "relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border",
                            theme.iconBox,
                          )}
                        >
                          <BadgeIcon
                            iconName={badge.icon_name}
                            className={cn(
                              "h-7 w-7",
                              theme.icon,
                              !badge.isUnlocked && "opacity-50",
                            )}
                          />
                          {!badge.isUnlocked && (
                            <span className="absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-700 text-white dark:bg-slate-600">
                              <Lock className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              "truncate font-black",
                              headingText,
                            )}
                          >
                            {badge.title}
                          </p>
                          <p className={cn("text-xs font-semibold", mutedText)}>
                            {badge.category}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Badge
                              variant="outline"
                              className={cn("text-[11px]", theme.badge)}
                            >
                              {theme.label}
                            </Badge>
                            <Badge
                              variant="outline"
                              className="border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300"
                            >
                              +{badge.xp_reward} XP
                            </Badge>
                            {badge.isSeasonal && (
                              <Badge
                                variant="outline"
                                className="border-orange-500/40 bg-orange-500/10 text-[11px] text-orange-700 dark:text-orange-300"
                              >
                                Musiman
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <p className={cn("text-sm leading-6", mutedText)}>
                        {badge.description}
                      </p>

                      {badge.isSeasonal && badge.periodLabel && (
                        <p
                          className={cn(
                            "flex items-center gap-1.5 text-xs font-semibold",
                            mutedText,
                          )}
                        >
                          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                          Periode {badge.periodLabel}
                          {badge.seasonalStatus === "ended" &&
                          !badge.isUnlocked
                            ? " · periode berakhir"
                            : ""}
                        </p>
                      )}

                      {badge.isUnlocked ? (
                        <p className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          Terbuka{earnedDate ? ` pada ${earnedDate}` : ""}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {percent !== null && (
                            <Progress
                              value={percent}
                              className={cn("h-2.5", progressBar)}
                            />
                          )}
                          <p className={cn("text-xs font-semibold", mutedText)}>
                            {badge.progressLabel ??
                              "Selesaikan syaratnya untuk membuka badge ini."}
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </section>
          )}
        </>
      )}
    </div>
  );
}
