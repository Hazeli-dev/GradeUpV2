import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  BookOpen,
  Calendar as CalendarIcon,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  PlayCircle,
  Sparkles,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ErrorState, PageSkeleton } from "@/components/shared/states";
import { initials } from "@/utils/format";
import { CHART_COLORS } from "@/constants";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { checkAndUnlockAchievements } from "@/services/achievement.service";
import {
  fetchLeaderboard,
  fetchLearningStreak,
  type LearningStreak,
} from "@/services/gamification.service";
import { StatCard } from "@/components/shared/stat-card";
import { resolveAvatarSrc } from "@/data/avatar-options";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { ClassRecommendations } from "@/components/student/class-recommendations";
import { TkaBanner } from "@/components/student/tka/tka-banner";
import { WeeklyTargetCard } from "@/components/student/weekly-target-card";

// ======================================================
// TYPES
// ======================================================

interface StudentProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  plan: string | null;
  is_premium: boolean;
  premium_until: string | null;
  target_exams: number;
  total_xp: number;
  education_level: string | null;
  grade: number | null;
}

interface BadgeItem {
  id: string;
  title: string;
  description: string;
  icon_name: string;
  category: string;
  rarity: string;
  xp_reward: number;
  earned_at: string;
}

interface CourseItem {
  id: string;
  title: string;
  category: string;
  status: string | null;
  premium: boolean;
  grade: number | null;
}

interface ExamSchedule {
  id: string;
  title: string;
  start_time: string;
  end_time: string | null;
  instructor: string;
  category: string;
  level: string;
  dateStr: string;
  grade: number | null;
  premium: boolean;
  total_questions: number | null;
  duration_minutes: number | null;
}

interface ExamAttempt {
  id: string;
  exam_id: string | null;
  status: string | null;
  is_passed: boolean | null;
  created_at: string | null;
  score: number | null;
  duration_seconds: number | null;
}

interface DailyActivity {
  day: string;
  jam: number;
}

type ExamStatus = "upcoming" | "available" | "finished";

// ======================================================
// CONSTANTS
// ======================================================

const DAY_LABELS = [
  "Min",
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
];

const TIME_ZONE = "Asia/Jakarta";

// ======================================================
// TAMPILAN (murni visual, tidak memengaruhi logika)
// ======================================================

const headingText = "text-slate-950 dark:text-white";

const listItem =
  "rounded-2xl border border-emerald-100 bg-emerald-50/50 transition-colors duration-300 hover:border-emerald-300/80 hover:bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:hover:border-emerald-700/70 dark:hover:bg-emerald-950/50";

const outlineBtn =
  "rounded-xl border-slate-300 text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800";

const ghostLink =
  "rounded-xl text-xs font-semibold text-teal-700 hover:bg-emerald-50 hover:text-teal-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200";

const primaryBtn =
  "rounded-xl bg-teal-700 font-bold text-white shadow-md shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400";

const accentTones = {
  emerald: "via-emerald-400/70",
  teal: "via-teal-400/70",
  amber: "via-amber-400/70",
  blue: "via-blue-400/60",
  slate: "via-slate-400/50",
} as const;

/** Garis aksen tipis di tepi atas kartu, warna berbeda per kartu. */
function CardAccent({
  tone = "emerald",
}: {
  tone?: keyof typeof accentTones;
}) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-6 top-0 h-[3px] rounded-full bg-gradient-to-r from-transparent ${accentTones[tone]} to-transparent`}
    />
  );
}

// ======================================================
// HELPERS
// ======================================================

function getJakartaDateKey(date: Date | string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(date));

  const year =
    parts.find((part) => part.type === "year")?.value ?? "";

  const month =
    parts.find((part) => part.type === "month")?.value ?? "";

  const day =
    parts.find((part) => part.type === "day")?.value ?? "";

  return `${year}-${month}-${day}`;
}

function formatTime(date: string): string {
  return new Date(date).toLocaleTimeString("id-ID", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("id-ID", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);

  const hours = Math.floor(minutes / 60);

  const remainingMinutes = minutes % 60;

  return hours > 0
    ? `${hours} jam ${remainingMinutes} menit`
    : `${remainingMinutes} menit`;
}

function formatCountdown(target: string, now: number): string {
  const difference = new Date(target).getTime() - now;

  if (difference <= 0) {
    return "Segera dimulai";
  }

  const days = Math.floor(difference / 86400000);

  const hours = Math.floor(
    (difference % 86400000) / 3600000
  );

  const minutes = Math.floor(
    (difference % 3600000) / 60000
  );

  if (days > 0) {
    return `${days} hari ${hours} jam lagi`;
  }

  if (hours > 0) {
    return `${hours} jam ${minutes} menit lagi`;
  }

  return `${minutes} menit lagi`;
}

/**
 * Semantik status mengikuti data nyata exam_packages: start_time
 * adalah tanggal rilis dan end_time umumnya kosong (tanpa
 * kedaluwarsa). Jadi ujian yang sudah rilis berstatus "Tersedia"
 * (bisa dikerjakan kapan saja), bukan "Sedang Aktif/Berlangsung".
 */
function getExamStatus(
  startTime: string,
  endTime: string | null,
  now: number
): ExamStatus {
  const start = new Date(startTime).getTime();

  if (Number.isNaN(start)) {
    return "finished";
  }

  if (now < start) {
    return "upcoming";
  }

  if (!endTime) {
    return "available";
  }

  const end = new Date(endTime).getTime();

  if (Number.isNaN(end)) {
    return "available";
  }

  return now <= end ? "available" : "finished";
}

function getStatusLabel(status: ExamStatus): string {
  if (status === "upcoming") return "Akan Dimulai";

  if (status === "available") return "Tersedia";

  return "Berakhir";
}

function getStatusClass(status: ExamStatus): string {
  if (status === "upcoming") {
    return "border-teal-500/20 bg-teal-500/10 text-teal-700 dark:text-emerald-400";
  }

  if (status === "available") {
    return "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
  }

  return "border-border bg-muted text-muted-foreground";
}

function getBadgeIcon(iconName: string, category: string) {
  const name = (iconName || "").toLowerCase();

  const categoryName = (category || "").toLowerCase();

  if (
    name.includes("book") ||
    categoryName.includes("baca")
  ) {
    return <BookOpen className="h-5 w-5" />;
  }

  if (
    name.includes("trophy") ||
    categoryName.includes("ujian")
  ) {
    return <Trophy className="h-5 w-5" />;
  }

  if (
    name.includes("zap") ||
    name.includes("xp")
  ) {
    return <Zap className="h-5 w-5 fill-current" />;
  }

  return <Award className="h-5 w-5" />;
}

// ======================================================
// COMPONENT
// ======================================================

export default function StudentOverviewPage() {
  const navigate = useNavigate();

  const { openUpgrade } = useUpgradeModal();

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [profile, setProfile] =
    useState<StudentProfile | null>(null);

  const [totalXp, setTotalXp] = useState(0);

  const [unlockedBadges, setUnlockedBadges] =
    useState<BadgeItem[]>([]);

  const [totalBadgesCount, setTotalBadgesCount] =
    useState(0);

  const [streak, setStreak] =
    useState<LearningStreak | null>(null);

  const [rank, setRank] = useState<number | null>(null);

  const [courses, setCourses] =
    useState<CourseItem[]>([]);

  // Materi terakhir yang benar-benar dibuka siswa (1 baris
  // learning_activities terbaru dari halaman materi).
  const [lastLesson, setLastLesson] = useState<{
    title: string;
    courseId: string;
    lessonId: string;
  } | null>(null);

  const [schedules, setSchedules] =
    useState<ExamSchedule[]>([]);

  const [examAttempts, setExamAttempts] =
    useState<ExamAttempt[]>([]);

  const [weeklyData, setWeeklyData] =
    useState<DailyActivity[]>(
      DAY_LABELS.map((day) => ({
        day,
        jam: 0,
      }))
    );

  const [inProgressCount, setInProgressCount] =
    useState(0);

  const [completedCount, setCompletedCount] =
    useState(0);

  const [completionPercentage, setCompletionPercentage] =
    useState(0);

  const [currentTargetExams, setCurrentTargetExams] =
    useState(10);

  const [totalDurationSeconds, setTotalDurationSeconds] =
    useState(0);

  const [selectedDate, setSelectedDate] =
    useState(new Date());

  const [currentMonth, setCurrentMonth] =
    useState(new Date());

  const [clockNow, setClockNow] =
    useState(Date.now());

  // ====================================================
  // CLOCK
  // ====================================================

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockNow(Date.now());
    }, 60000);

    return () => window.clearInterval(timer);
  }, []);

  // ====================================================
  // CALENDAR
  // ====================================================

  const monthInfo = useMemo(
    () => ({
      firstDay: new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth(),
        1
      ).getDay(),

      daysInMonth: new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth() + 1,
        0
      ).getDate(),
    }),
    [currentMonth]
  );

  const mostActiveDay = useMemo(() => {
    if (weeklyData.length === 0) return null;

    const best = weeklyData.reduce(
      (current, next) => (next.jam > current.jam ? next : current),
      weeklyData[0]
    );

    return best.jam > 0 ? best.day : null;
  }, [weeklyData]);

  // ====================================================
  // FETCH ALL EXAM ATTEMPTS
  // ====================================================

  async function fetchAllAttempts(
    userId: string
  ): Promise<ExamAttempt[]> {
    const pageSize = 1000;

    let from = 0;

    const rows: ExamAttempt[] = [];

    while (true) {
      const { data, error } = await supabase
        .from("exam_attempts")
        .select(
          "id,exam_id,status,is_passed,created_at,score,duration_seconds"
        )
        .eq("user_id", userId)
        .order("created_at", {
          ascending: false,
        })
        .range(from, from + pageSize - 1);

      if (error) {
        throw error;
      }

      const page = (data ?? []) as ExamAttempt[];

      rows.push(...page);

      if (page.length < pageSize) {
        break;
      }

      from += pageSize;
    }

    return rows;
  }

  // Streak belajar diambil terpisah; bila gagal, kartu streak
  // disembunyikan dan Overview tetap tampil normal.
  useEffect(() => {
    let cancelled = false;

    void fetchLearningStreak().then((data) => {
      if (!cancelled && data) {
        setStreak(data);
      }
    });

    // Peringkat musim ini; cukup satu entri papan agar ringan.
    void fetchLeaderboard(1).then((board) => {
      if (!cancelled && board?.me?.rank) {
        setRank(board.me.rank);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // ====================================================
  // FETCH DASHBOARD DATA
  // ====================================================

  useEffect(() => {
    let cancelled = false;

    async function fetchOverviewData() {
      setLoading(true);

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          throw authError;
        }

        if (!user) {
          if (!cancelled) {
            navigate("/login");
          }

          return;
        }

        // Periksa badge SEBELUM mengambil daftar badge & profil, supaya
        // badge yang baru terbuka (beserta XP-nya) langsung tampil pada
        // muatan ini. Kegagalan ditangani diam-diam oleh service.
        const newlyUnlocked = await checkAndUnlockAchievements();

        if (newlyUnlocked > 0 && !cancelled) {
          toast.success(
            newlyUnlocked === 1
              ? "Selamat! Kamu membuka badge baru!"
              : `Selamat! Kamu membuka ${newlyUnlocked} badge baru!`
          );
        }

        const [
          profileResult,
          examsResult,
          attempts,
          learningResult,
          achievementsResult,
          badgesResult,
          lastLessonResult,
        ] = await Promise.all([
          // PROFILE
          supabase
            .from("profiles")
            .select(
              "id,email,full_name,avatar_url,plan,is_premium,premium_until,target_exams,total_xp,education_level,grade"
            )
            .eq("id", user.id)
            .maybeSingle(),

          // EXAM SCHEDULE
          supabase
            .from("exam_packages")
            .select(
              "id,title,start_time,end_time,created_at,instructor_name,category,level,grade,premium,total_questions,duration_minutes"
            )
            .eq("is_published", true)
            .eq("is_active", true)
            .eq("status", "Published")
            // Tryout TKA punya portal sendiri (/dashboard/tka).
            .not("category", "like", "TKA %")
            .order("category", { ascending: true })
            .order("title", { ascending: true }),

          // EXAM ATTEMPTS
          fetchAllAttempts(user.id),

          // LEARNING ACTIVITIES (durasi belajar materi minggu ini)
          supabase
            .from("learning_activities")
            .select("created_at,duration_seconds")
            .eq("user_id", user.id)
            .eq("status", "completed")
            // Grafik hanya menghitung minggu berjalan (WIB);
            // jendela 8 hari adalah superset-nya dan filter
            // klien di bawah tetap menjadi penentu akhir.
            .gte(
              "created_at",
              new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()
            )
            .order("created_at", { ascending: false })
            .limit(1000),

          // STUDENT ACHIEVEMENTS
          supabase
            .from("student_achievements")
            .select("badge_id,earned_at")
            .eq("user_id", user.id),

          // BADGE CATALOG
          supabase
            .from("badges")
            .select(
              "id,title,description,icon_name,category,rarity,xp_reward,is_premium_only,required_value"
            ),

          // MATERI TERAKHIR DIBUKA (hemat: 1 baris saja)
          supabase
            .from("learning_activities")
            .select("title,metadata")
            .eq("user_id", user.id)
            .eq("metadata->>source", "LessonLearningPage")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        if (cancelled) return;

        if (profileResult.error) {
          throw profileResult.error;
        }

        if (examsResult.error) {
          throw examsResult.error;
        }

        if (learningResult.error) {
          throw learningResult.error;
        }

        if (achievementsResult.error) {
          throw achievementsResult.error;
        }

        if (badgesResult.error) {
          throw badgesResult.error;
        }

        // Kegagalan query materi terakhir tidak boleh
        // menjatuhkan dasbor; kartu jatuh ke rekomendasi.
        const lastMeta = (lastLessonResult.data?.metadata ??
          null) as { course_id?: unknown; lesson_id?: unknown } | null;
        if (
          lastLessonResult.data?.title &&
          typeof lastMeta?.course_id === "string" &&
          typeof lastMeta?.lesson_id === "string"
        ) {
          setLastLesson({
            title: lastLessonResult.data.title,
            courseId: lastMeta.course_id,
            lessonId: lastMeta.lesson_id,
          });
        }

        // ----------------------------------------------
        // PROFILE
        // ----------------------------------------------

        const rawProfile = profileResult.data;

        const nextProfile: StudentProfile = rawProfile
          ? {
              id: rawProfile.id,

              email:
                rawProfile.email ??
                user.email ??
                "",

              full_name:
                rawProfile.full_name ||
                user.user_metadata?.full_name ||
                user.email?.split("@")[0] ||
                "Siswa",

              avatar_url: rawProfile.avatar_url ?? null,

              plan: rawProfile.plan ?? "Free",

              is_premium:
                rawProfile.is_premium === true,

              premium_until:
                rawProfile.premium_until ?? null,

              target_exams:
                Number(rawProfile.target_exams ?? 10),

              total_xp:
                Number(rawProfile.total_xp ?? 0),

              education_level:
                rawProfile.education_level ?? null,

              grade:
                rawProfile.grade != null &&
                Number.isFinite(Number(rawProfile.grade))
                  ? Number(rawProfile.grade)
                  : null,
            }
          : {
              id: user.id,
              email: user.email ?? "",
              full_name:
                user.user_metadata?.full_name ||
                user.email?.split("@")[0] ||
                "Siswa",
              avatar_url: null,
              plan: "Free",
              is_premium: false,
              premium_until: null,
              target_exams: 10,
              total_xp: 0,
              education_level: null,
              grade: null,
            };

        setProfile(nextProfile);

        setTotalXp(nextProfile.total_xp);

        const target =
          nextProfile.target_exams > 0
            ? nextProfile.target_exams
            : 10;

        setCurrentTargetExams(target);

        // ----------------------------------------------
        // REAL BADGES
        // ----------------------------------------------

        const badgeCatalog = (badgesResult.data ??
          []) as Array<{
          id: string;
          title: string | null;
          description: string | null;
          icon_name: string | null;
          category: string | null;
          rarity: string | null;
          xp_reward: number | null;
        }>;

        const earnedRows = (
          achievementsResult.data ?? []
        ) as Array<{
          badge_id: string;
          earned_at: string | null;
        }>;

        const earnedMap = new Map(
          earnedRows.map((row) => [
            row.badge_id,
            row.earned_at,
          ])
        );

        setTotalBadgesCount(badgeCatalog.length);

        setUnlockedBadges(
          badgeCatalog
            .filter((badge) =>
              earnedMap.has(badge.id)
            )
            .map((badge) => ({
              id: badge.id,
              title: badge.title || "Badge",
              description: badge.description || "",
              icon_name: badge.icon_name || "",
              category: badge.category || "Umum",
              rarity: badge.rarity || "common",
              xp_reward: Number(
                badge.xp_reward ?? 0
              ),
              earned_at:
                earnedMap.get(badge.id) || "",
            }))
        );

        // ----------------------------------------------
        // COURSES
        // ----------------------------------------------

        // Materi Tersedia mengikuti profil: jenjang/fase kelas
        // siswa, dengan kursus gratis selalu di depan. Kursus
        // gratis saat ini SD fase awal, jadi untuk kelas 6+
        // query fase saja menghasilkan semua Premium; karena itu
        // kursus gratis diambil terpisah lalu digabung di depan
        // (label kelasnya tetap tampil di badge). Profil kosong
        // -> kursus gratis saja (jalur masuk), bukan terbaru
        // global yang bisa jadi TKA SMA Premium untuk anak SD.
        {
          const level = nextProfile.education_level;
          const grade = nextProfile.grade;
          const catalogLevel =
            level === "SMK" ? "SMA" : level;
          const phaseGrades =
            grade == null
              ? []
              : grade <= 2
                ? [1]
                : grade <= 4
                  ? [3]
                  : grade <= 6
                    ? [5, 6]
                    : grade <= 9
                      ? [7, 9]
                      : grade === 10
                        ? [10]
                        : [11, 12];

          const hasProfilePhase =
            Boolean(catalogLevel) && phaseGrades.length > 0;

          let phaseQuery = supabase
            .from("courses")
            .select("id,title,category,status,premium,grade")
            .eq("status", "Published")
            .order("premium", { ascending: true })
            .order("created_at", { ascending: false })
            .limit(3);

          if (hasProfilePhase) {
            phaseQuery = phaseQuery
              .eq("level", catalogLevel)
              .in("grade", phaseGrades);
          } else {
            phaseQuery = phaseQuery.eq("premium", false);
          }

          // Kursus gratis di depan, apa pun fase siswa.
          const freeQuery = supabase
            .from("courses")
            .select("id,title,category,status,premium,grade")
            .eq("status", "Published")
            .eq("premium", false)
            .order("created_at", { ascending: false })
            .limit(2);

          const [phaseResult, freeResult] = await Promise.all([
            phaseQuery,
            freeQuery,
          ]);
          if (phaseResult.error) throw phaseResult.error;
          if (freeResult.error) throw freeResult.error;
          if (cancelled) return;

          const seenCourseIds = new Set<string>();
          const courseRows = [
            ...(freeResult.data ?? []),
            ...(phaseResult.data ?? []),
          ]
            .filter((course) => {
              if (seenCourseIds.has(course.id)) return false;
              seenCourseIds.add(course.id);
              return true;
            })
            .slice(0, 4);

          setCourses(
            courseRows.map((course) => ({
              id: course.id,
              title: course.title || "Materi Belajar",
              category: course.category || "Umum",
              status: course.status ?? null,
              premium: Boolean(course.premium),
              grade: course.grade ?? null,
            }))
          );
        }

        // ----------------------------------------------
        // EXAM SCHEDULES
        // ----------------------------------------------

        setExamAttempts(attempts);

        setSchedules(
          (examsResult.data ?? [])
            .map((exam) => {
              // start_time kosong = sudah tersedia sejak paket
              // dibuat (semantik sama halaman Paket Ujian).
              const startTime =
                exam.start_time || exam.created_at;

              return {
                id: exam.id,
                title: exam.title || "Ujian",
                start_time: startTime,
                end_time: exam.end_time ?? null,
                instructor:
                  exam.instructor_name ||
                  "Tim Academic GradeUp",
                category: exam.category || "Umum",
                level: exam.level || "Semua Jenjang",
                dateStr: getJakartaDateKey(startTime),
                grade:
                  exam.grade != null &&
                  Number.isFinite(Number(exam.grade))
                    ? Number(exam.grade)
                    : null,
                premium: exam.premium === true,
                total_questions:
                  exam.total_questions != null
                    ? Number(exam.total_questions)
                    : null,
                duration_minutes:
                  exam.duration_minutes != null
                    ? Number(exam.duration_minutes)
                    : null,
              };
            })
            .filter(
              (exam) =>
                exam.start_time &&
                !Number.isNaN(
                  new Date(exam.start_time).getTime()
                )
            )
        );

        // ----------------------------------------------
        // WEEKLY PERIOD (WIB)
        // ----------------------------------------------

        const todayKey = getJakartaDateKey(new Date());

        const todayUtc = new Date(`${todayKey}T00:00:00Z`);

        const weekStart = new Date(todayUtc);

        weekStart.setUTCDate(
          todayUtc.getUTCDate() - todayUtc.getUTCDay()
        );

        const weekStartKey = weekStart
          .toISOString()
          .slice(0, 10);

        // ----------------------------------------------
        // WEEKLY EXAM STATISTICS
        // ----------------------------------------------

        let completed = 0;
        let inProgress = 0;
        let durationTotal = 0;

        const secondsByDay = Array(7).fill(0) as number[];

        attempts.forEach((attempt) => {
          const status = (
            attempt.status ?? ""
          ).toLowerCase();

          const isOngoing =
            status === "in_progress" ||
            status === "in-progress" ||
            status === "started";

          // Ujian yang masih berjalan tetap ditampilkan
          // berdasarkan status saat ini.
          if (isOngoing) {
            inProgress += 1;
          }

          if (!attempt.created_at) return;

          const key = getJakartaDateKey(
            attempt.created_at
          );

          // Hanya aktivitas minggu berjalan yang dihitung
          if (key < weekStartKey || key > todayKey) {
            return;
          }

          const index = new Date(
            `${key}T00:00:00Z`
          ).getUTCDay();

          const duration = Math.max(
            0,
            Number(attempt.duration_seconds ?? 0)
          );

          secondsByDay[index] += duration;

          durationTotal += duration;

          if (
            status === "completed" ||
            status === "finished"
          ) {
            completed += 1;
          }
        });

        // Durasi belajar materi minggu ini (learning_activities).
        // Pola filter sama seperti attempts di atas: hanya
        // aktivitas minggu berjalan (WIB) yang dihitung.
        (
          (learningResult.data ?? []) as Array<{
            created_at: string | null;
            duration_seconds: number | null;
          }>
        ).forEach((activity) => {
          if (!activity.created_at) return;

          const key = getJakartaDateKey(activity.created_at);

          if (key < weekStartKey || key > todayKey) {
            return;
          }

          const index = new Date(`${key}T00:00:00Z`).getUTCDay();

          const duration = Math.max(
            0,
            Number(activity.duration_seconds ?? 0)
          );

          secondsByDay[index] += duration;

          durationTotal += duration;
        });

        setCompletedCount(completed);

        setInProgressCount(inProgress);

        setTotalDurationSeconds(durationTotal);

        // Target dihitung dari ujian selesai minggu ini
        setCompletionPercentage(
          Math.min(
            100,
            Number(
              ((completed / target) * 100).toFixed(1)
            )
          )
        );

        // ----------------------------------------------
        // WEEKLY ACTIVITY CHART
        // ----------------------------------------------

        setWeeklyData(
          DAY_LABELS.map((day, index) => ({
            day,
            jam: Number(
              (secondsByDay[index] / 3600).toFixed(2)
            ),
          }))
        );
      } catch (error) {
        console.error(
          "Gagal memuat dashboard siswa:",
          error
        );
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchOverviewData();

    return () => {
      cancelled = true;
    };
  }, [navigate, reloadKey]);

  // ====================================================
  // LOADING
  // ====================================================

  if (loading) {
    return <PageSkeleton />;
  }

  if (loadFailed && !profile) {
    return (
      <ErrorState
        message="Dashboard gagal dimuat. Periksa koneksimu lalu tekan Coba Lagi."
        onRetry={() => {
          setLoadFailed(false);
          setLoading(true);
          setReloadKey((key) => key + 1);
        }}
      />
    );
  }

  // ====================================================
  // PREMIUM VALIDATION
  // ====================================================

  const premiumUntil = profile?.premium_until
    ? new Date(profile.premium_until).getTime()
    : 0;

  const isPremium = Boolean(
    profile?.plan === "Premium" &&
      profile?.is_premium === true &&
      Number.isFinite(premiumUntil) &&
      premiumUntil > clockNow
  );

  const studentName =
    profile?.full_name || "Siswa";

  const avatarSrc = resolveAvatarSrc(profile?.avatar_url);

  // ====================================================
  // SCHEDULE DATA
  // ====================================================

  const selectedDateKey =
    getJakartaDateKey(selectedDate);

  const schedulesWithStatus = schedules.map(
    (schedule) => ({
      ...schedule,
      status: getExamStatus(
        schedule.start_time,
        schedule.end_time,
        clockNow
      ),
    })
  );

  const todaySchedules = schedulesWithStatus
    .filter(
      (schedule) =>
        schedule.dateStr === getJakartaDateKey(new Date(clockNow))
    )
    .sort(
      (a, b) =>
        new Date(a.start_time).getTime() -
        new Date(b.start_time).getTime()
    );

  const selectedSchedules = schedulesWithStatus
    .filter(
      (schedule) =>
        schedule.dateStr === selectedDateKey
    )
    .sort(
      (a, b) =>
        new Date(a.start_time).getTime() -
        new Date(b.start_time).getTime()
    );

  // Katalog ujian sudah lengkap dan tidak bertambah terus,
  // jadi rekomendasi berbasis progres siswa sendiri: paket
  // kelasnya yang sedang berjalan, lalu yang belum pernah
  // dikerjakan, terakhir nilai terendah untuk diulang.
  // Kelas belum diisi -> jangan rekomendasikan paket kelas mana
  // pun (dulu seluruh katalog ikut, sehingga siswa baru bisa
  // diarahkan ke paket jenjang lain). Ajakan onboarding yang
  // meminta jenjang/kelas; kartu di bawah menjelaskan itu.
  const classSchedules =
    profile?.grade != null
      ? schedulesWithStatus.filter(
          (schedule) => schedule.grade === profile.grade
        )
      : [];

  const bestScoreByExam = new Map<string, number>();
  const inProgressExamIds = new Set<string>();

  examAttempts.forEach((attempt) => {
    if (!attempt.exam_id) return;

    const status = (attempt.status ?? "").toLowerCase();

    if (
      status === "in_progress" ||
      status === "in-progress" ||
      status === "started"
    ) {
      inProgressExamIds.add(attempt.exam_id);
    }

    if (status === "completed" || status === "finished") {
      const score = Number(attempt.score ?? 0);
      const previous = bestScoreByExam.get(attempt.exam_id);

      if (previous == null || score > previous) {
        bestScoreByExam.set(attempt.exam_id, score);
      }
    }
  });

  const availableClassExams = classSchedules.filter(
    (schedule) => schedule.status === "available"
  );

  const doneClassCount = classSchedules.filter((schedule) =>
    bestScoreByExam.has(schedule.id)
  ).length;

  const classExamTotal = classSchedules.length;

  const classExamProgress =
    classExamTotal > 0
      ? Math.round((doneClassCount / classExamTotal) * 100)
      : 0;

  const inProgressExam = availableClassExams.find((schedule) =>
    inProgressExamIds.has(schedule.id)
  );

  const untouchedExam = availableClassExams.find(
    (schedule) => !bestScoreByExam.has(schedule.id)
  );

  const lowestScoreExam = [...availableClassExams]
    .filter((schedule) => bestScoreByExam.has(schedule.id))
    .sort(
      (a, b) =>
        (bestScoreByExam.get(a.id) ?? 0) -
        (bestScoreByExam.get(b.id) ?? 0)
    )[0];

  const recommendedExam =
    inProgressExam ?? untouchedExam ?? lowestScoreExam;

  const recommendationReason = !recommendedExam
    ? ""
    : inProgressExam
      ? "Sedang kamu kerjakan — lanjutkan sampai selesai."
      : untouchedExam
        ? "Belum pernah kamu kerjakan."
        : `Semua paket kelasmu sudah dikerjakan. Nilai terendahmu ${Math.round(
            bestScoreByExam.get(recommendedExam.id) ?? 0
          )} — coba lagi untuk menaikkannya.`;

  // Kartu hero memakai rekomendasi yang sama; ujian terjadwal
  // terdekat hanya bila belum ada rekomendasi tersedia.
  const nextUpcomingExam = classSchedules
    .filter((schedule) => schedule.status === "upcoming")
    .sort(
      (a, b) =>
        new Date(a.start_time).getTime() -
        new Date(b.start_time).getTime()
    )[0];

  const nextExam = recommendedExam ?? nextUpcomingExam;

  // ====================================================
  // BADGE RARITY
  // ====================================================

  const rarityBadge = (rarity: string) => {
    const styles: Record<string, string> = {
      common:
        "border-slate-500/20 bg-slate-500/10 text-slate-500",

      rare:
        "border-blue-500/30 bg-blue-500/15 text-blue-500",

      epic:
        "border-emerald-500/30 bg-emerald-500/15 text-emerald-500",

      legendary:
        "border-amber-500/30 bg-amber-500/15 text-amber-500",
    };

    const normalized = rarity.toLowerCase();

    return (
      <Badge
        variant="outline"
        className={`text-[10px] ${
          styles[normalized] || styles.common
        }`}
      >
        {normalized.charAt(0).toUpperCase() +
          normalized.slice(1)}
      </Badge>
    );
  };

  // ====================================================
  // CALENDAR NAVIGATION
  // ====================================================

  const changeMonth = (amount: number) => {
    setCurrentMonth(
      (current) =>
        new Date(
          current.getFullYear(),
          current.getMonth() + amount,
          1
        )
    );
  };

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="relative isolate overflow-hidden rounded-3xl border border-emerald-300/30 gu-ops-card p-5 text-slate-950 dark:text-white  ring-1 ring-inset ring-emerald-900/5 dark:ring-white/10 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_15%_0%,rgba(52,211,153,0.25),transparent_50%),radial-gradient(circle_at_100%_100%,rgba(20,184,166,0.22),transparent_45%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgba(167,243,208,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(167,243,208,0.08)_1px,transparent_1px)] [background-size:40px_40px] [mask-image:radial-gradient(ellipse_at_top_right,#000,transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full border border-emerald-300/30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-2 -top-10 -z-10 h-40 w-40 rounded-full bg-emerald-400/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-emerald-200/60 to-transparent"
        />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-14 w-14 border-2 border-emerald-300/60 shadow-lg shadow-emerald-950/30">
              {avatarSrc && (
                <AvatarImage
                  src={avatarSrc}
                  alt={studentName}
                />
              )}
              <AvatarFallback className="bg-emerald-400 font-bold text-[#123b29]">
                {initials(studentName)}
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0">
              <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Halo, {studentName} 👋
              </h1>

              <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-emerald-100/80 sm:text-sm">
                {isPremium && profile?.premium_until
                  ? `Member Premium s/d ${new Date(
                      profile.premium_until
                    ).toLocaleDateString("id-ID", {
                      timeZone: TIME_ZONE,
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}`
                  : "Selamat datang kembali! Pantau ringkasan belajar Anda hari ini."}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/20 bg-emerald-50 dark:bg-white/15 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-emerald-100 ring-1 ring-inset ring-emerald-900/5 dark:ring-white/20">
                  <Zap className="h-3 w-3 fill-current text-amber-300" />
                  +{totalXp} XP
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/20 bg-emerald-50 dark:bg-white/15 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-emerald-100 ring-1 ring-inset ring-emerald-900/5 dark:ring-white/20">
                  <CheckCircle2 className="h-3 w-3 text-slate-600 dark:text-emerald-300" />
                  {completedCount} / {currentTargetExams} ujian minggu ini
                </span>
              </div>
            </div>
          </div>

          {isPremium ? (
            <Badge className="shrink-0 gap-1 self-start border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 font-bold text-amber-700 dark:text-amber-200 ring-1 ring-inset ring-amber-300/40 shadow-[0_0_28px_-8px_rgba(251,191,36,0.6)] sm:self-center">
              <Crown className="h-4 w-4 fill-current" />
              Premium
            </Badge>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 gap-2 self-start rounded-xl border-emerald-300/40 bg-emerald-50 dark:bg-white/10 font-bold text-slate-950 dark:text-white transition-colors duration-300 hover:border-emerald-200/60 hover:bg-emerald-50 dark:bg-white/20 hover:text-slate-950 dark:text-white sm:self-center"
              onClick={openUpgrade}
            >
              <Sparkles className="h-4 w-4 text-amber-300" />
              Upgrade Premium
            </Button>
          )}
        </div>
      </div>

      {/* RINGKASAN OPERASIONAL */}
      <section aria-label="Ringkasan belajar" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total XP" value={totalXp.toLocaleString("id-ID")} icon={Zap} period="Semua waktu" hint="XP terkumpul dari belajarmu" />
        <StatCard label="Streak Belajar" value={streak ? `${streak.currentStreak} hari` : "—"} icon={Flame} period="Hari ini" hint={streak?.todayDone ? "Sudah belajar hari ini" : "Belajar hari ini untuk menjaga streak"} />
        <StatCard label="Peringkat Musim Ini" value={rank ? `#${rank}` : "—"} icon={Trophy} period="Musim ini" hint={rank ? "Berdasarkan XP musim ini" : "Selesaikan belajar untuk masuk peringkat"} />
        <StatCard label="Ujian Minggu Ini" value={`${completedCount} / ${currentTargetExams}`} icon={CheckCircle2} period="Minggu ini" hint="Ujian selesai dari target mingguanmu" />
      </section>

      {/* LANJUT BELAJAR + JADWAL HARI INI */}
      <section className="grid gap-4 lg:grid-cols-3" aria-label="Lanjut belajar dan jadwal hari ini">
        <Card className="gu-ops-card overflow-hidden lg:col-span-2">
          <CardContent className="flex h-full flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex min-w-0 items-start gap-4">
              <span className="gu-icon-chip h-12 w-12"><BookOpen className="h-6 w-6" /></span>
              <div className="min-w-0">
                <span className="gu-period-pill">{lastLesson ? "Terakhir dibuka" : "Rekomendasi materi"}</span>
                <h2 className={`mt-3 text-xl font-extrabold leading-snug tracking-tight ${headingText}`}>
                  {lastLesson?.title ?? courses[0]?.title ?? "Pilih materi pertamamu"}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {lastLesson
                    ? "Lanjutkan materi terakhir yang kamu buka."
                    : courses[0]
                      ? `${courses[0].category}${courses[0].grade != null ? ` · Kelas ${courses[0].grade}` : ""}${courses[0].premium && !isPremium ? " · Khusus Premium" : ""}`
                      : "Materi yang sesuai kelasmu akan tampil di sini."}
                </p>
              </div>
            </div>
            <Button className={`shrink-0 gap-2 ${primaryBtn}`} onClick={() => navigate(lastLesson ? `/dashboard/courses/${lastLesson.courseId}/learn/${lastLesson.lessonId}` : courses[0] ? `/dashboard/courses/${courses[0].id}` : "/dashboard/courses")}>
              {!lastLesson && courses[0]?.premium && !isPremium ? "Lihat Premium" : "Buka Materi"}
              <ChevronRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>

        <Card className="gu-ops-card overflow-hidden">
          <CardContent className="flex h-full flex-col p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="gu-icon-chip"><CalendarClock className="h-5 w-5" /></span>
                <h2 className={`text-base font-extrabold ${headingText}`}>Jadwal Hari Ini</h2>
              </div>
              <span className="gu-period-pill">Hari ini</span>
            </div>
            <p className="gu-metric-value mt-5">{todaySchedules.length}</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {todaySchedules[0]
                ? `${todaySchedules[0].title} · ${formatTime(todaySchedules[0].start_time)} WIB`
                : "Tidak ada jadwal ujian hari ini."}
            </p>
            <Button variant="outline" className={`mt-auto w-full ${outlineBtn}`} onClick={() => navigate("/dashboard/exams")}>
              Lihat Paket Ujian
            </Button>
          </CardContent>
        </Card>
      </section>

      {/* NEXT EXAM */}

      {nextExam && (
        <Card className="relative overflow-hidden rounded-3xl border border-emerald-300/60 bg-gradient-to-r from-emerald-100/80 via-white/90 to-white/90 shadow-[0_14px_40px_-26px_rgba(15,118,110,0.45)] dark:border-emerald-800/50 dark:from-emerald-950/60 dark:via-slate-900/85 dark:to-slate-900/85 gu-fresh-glow">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-4 left-0 w-1.5 rounded-r-full bg-gradient-to-b from-teal-600 to-emerald-400"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-emerald-300/30 blur-3xl dark:bg-emerald-500/10"
          />

          <CardContent className="relative flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-700 to-emerald-500 text-white shadow-md shadow-teal-700/25 dark:from-emerald-500 dark:to-teal-400 dark:text-slate-950">
                {nextExam.status === "available" ? (
                  <PlayCircle className="h-6 w-6" />
                ) : (
                  <CalendarClock className="h-6 w-6" />
                )}
              </div>

              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-emerald-300">
                    {nextExam.status === "available"
                      ? "Ujian Berikutnya untukmu"
                      : "Ujian Berikutnya"}
                  </p>

                  <Badge
                    variant="outline"
                    className={getStatusClass(
                      nextExam.status
                    )}
                  >
                    {getStatusLabel(nextExam.status)}
                  </Badge>

                  {nextExam.premium && !isPremium && (
                    <Badge
                      variant="outline"
                      className="border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    >
                      Khusus Premium
                    </Badge>
                  )}
                </div>

                <h2
                  className={`text-base font-extrabold sm:text-lg ${headingText}`}
                >
                  {nextExam.title}
                </h2>

                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {nextExam.category} · {nextExam.level}
                </p>

                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-teal-600 dark:text-emerald-400" />
                  {formatDate(nextExam.start_time)} ·{" "}
                  {formatTime(nextExam.start_time)} WIB
                </p>

                <p className="mt-2 text-base font-extrabold text-teal-700 dark:text-emerald-300">
                  {nextExam.status === "upcoming"
                    ? formatCountdown(
                        nextExam.start_time,
                        clockNow
                      )
                    : recommendationReason}
                </p>
              </div>
            </div>

            <Button
              onClick={() =>
                navigate(
                  nextExam.status === "available"
                    ? `/dashboard/exams/${nextExam.id}`
                    : "/dashboard/exams"
                )
              }
              className={`shrink-0 gap-2 ${primaryBtn}`}
            >
              {nextExam.status === "available"
                ? nextExam.premium && !isPremium
                  ? "Lihat Premium"
                  : "Kerjakan Sekarang"
                : "Lihat Ujian"}
              <ChevronRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* TARGET BELAJAR MINGGUAN */}

      <WeeklyTargetCard />

      {/* REKOMENDASI SESUAI KELAS */}

      <ClassRecommendations />

      {/* PERSIAPAN TKA — kartu ajakan ke portal TKA (jenjang mengikuti kelas profil). */}
      <TkaBanner />

      {/* MAIN GRID */}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* LEFT CONTENT */}

        <div className="space-y-6 lg:col-span-2">
          {/* WEEKLY ACTIVITY */}

          <Card className="card-premium">
            <CardAccent tone="emerald" />

            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle
                  className={`text-lg font-extrabold tracking-tight ${headingText}`}
                >
                  Aktivitas Belajar Saya
                </CardTitle>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Durasi belajar (ujian + materi) minggu ini
                </p>
              </div>

              <Badge
                variant="outline"
                className="border-teal-200/80 bg-teal-50 text-xs font-semibold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200"
              >
                Mingguan
              </Badge>
            </CardHeader>

            <CardContent>
              <div className="rounded-2xl border border-emerald-100 bg-gradient-to-b from-emerald-50 via-white to-teal-50/60 p-2 dark:border-emerald-900/40 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/30">
                <div className="h-52 w-full pt-2">
                  <ResponsiveContainer
                    width="100%"
                    height="100%"
                  >
                    <AreaChart
                      data={weeklyData}
                      margin={{
                        top: 10,
                        right: 14,
                        left: 0,
                        bottom: 4,
                      }}
                    >
                      <defs>
                        <linearGradient
                          id="gradeUpActivityFill"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor={CHART_COLORS.secondary}
                            stopOpacity={0.35}
                          />

                          <stop
                            offset="55%"
                            stopColor={CHART_COLORS.secondary}
                            stopOpacity={0.12}
                          />

                          <stop
                            offset="100%"
                            stopColor={CHART_COLORS.secondary}
                            stopOpacity={0.01}
                          />
                        </linearGradient>
                      </defs>

                      <CartesianGrid
                        strokeDasharray="4 6"
                        vertical={false}
                        stroke="hsl(var(--border))"
                        strokeOpacity={0.55}
                      />

                      <XAxis
                        dataKey="day"
                        tickLine={false}
                        axisLine={false}
                        interval={0}
                        minTickGap={4}
                        padding={{ left: 10, right: 10 }}
                        tick={{
                          fill: "hsl(var(--muted-foreground))",
                          fontSize: 11,
                        }}
                      />

                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={36}
                        tick={{
                          fill: "hsl(var(--muted-foreground))",
                          fontSize: 11,
                        }}
                        tickFormatter={(value) =>
                          `${value}j`
                        }
                      />

                      <Tooltip
                        cursor={{
                          stroke: CHART_COLORS.primary,
                          strokeOpacity: 0.35,
                          strokeDasharray: "4 4",
                        }}
                        contentStyle={{
                          backgroundColor:
                            "hsl(var(--card))",
                          border:
                            "1px solid hsl(var(--border))",
                          borderRadius: "14px",
                          boxShadow:
                            "0 16px 36px -16px rgba(6,78,59,0.35)",
                          fontSize: "12px",
                          padding: "10px 12px",
                        }}
                        formatter={(value) => [
                          `${Number(value).toFixed(2)} jam`,
                          "Durasi Belajar",
                        ]}
                      />

                      <Area
                        type="monotone"
                        dataKey="jam"
                        name="Durasi Belajar"
                        stroke={CHART_COLORS.primary}
                        strokeWidth={2.75}
                        fill="url(#gradeUpActivityFill)"
                        dot={{
                          r: 3,
                          fill: CHART_COLORS.secondary,
                          strokeWidth: 2,
                          stroke: "hsl(var(--card))",
                        }}
                        activeDot={{
                          r: 5.5,
                          fill: CHART_COLORS.primary,
                          strokeWidth: 2.5,
                          stroke: "hsl(var(--card))",
                        }}
                        animationDuration={650}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-emerald-500" />
                  Total minggu ini: {formatDuration(totalDurationSeconds)}
                </span>

                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                  <CalendarClock className="h-3.5 w-3.5 text-emerald-500" />
                  Hari teraktif: {mostActiveDay ?? "—"}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* STATISTICS */}

          <Card className="card-premium">
            <CardAccent tone="teal" />

            <CardHeader className="pb-2">
              <CardTitle
                className={`text-lg font-extrabold tracking-tight ${headingText}`}
              >
                Statistik Progres
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Target Mingguan ({completedCount} / {currentTargetExams} Ujian)
                  </p>

                  <p className="text-gradient text-4xl font-black tracking-tight">
                    {completionPercentage}%
                  </p>
                </div>

                <span className="flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  <TrendingUp className="h-3.5 w-3.5" />
                  Target: {currentTargetExams} Ujian
                </span>
              </div>

              <Progress
                value={completionPercentage}
                className="h-3 rounded-full bg-emerald-100 dark:bg-slate-800 [&>div]:bg-gradient-to-r [&>div]:from-teal-600 [&>div]:to-emerald-400"
              />

              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-2xl border border-teal-500/20 bg-gradient-to-br from-teal-500/10 to-teal-500/[0.03] p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white shadow-md shadow-teal-600/25">
                      <Clock className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="text-lg font-extrabold text-teal-700 dark:text-teal-300">
                        {inProgressCount}
                      </p>

                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Sedang Berjalan
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 to-emerald-500/[0.03] p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-white shadow-md shadow-emerald-500/25">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                        {completedCount}
                      </p>

                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Ujian Selesai Minggu Ini
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* AVAILABLE COURSES */}

          <Card className="card-premium">
            <CardAccent tone="emerald" />

            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle
                className={`text-lg font-extrabold tracking-tight ${headingText}`}
              >
                Materi Tersedia
              </CardTitle>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className={ghostLink}
                >
                  <Link to="/dashboard/courses?akses=gratis">
                    Materi Gratis
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className={ghostLink}
                >
                  <Link to="/dashboard/courses">
                    Lihat Semua
                  </Link>
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {courses.length === 0 ? (
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-5 text-center dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <BookOpen className="mx-auto mb-2 h-8 w-8 text-emerald-500" />

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Belum ada materi yang tersedia.
                  </p>

                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                    className={`mt-3 ${outlineBtn}`}
                  >
                    <Link to="/dashboard/courses">Jelajahi Materi</Link>
                  </Button>
                </div>
              ) : (
                courses.map((course) => (
                  <div
                    key={course.id}
                    className={`flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between ${listItem}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25 dark:from-emerald-500 dark:to-teal-400 dark:text-slate-950">
                        <BookOpen className="h-5 w-5" />
                      </div>

                      <div>
                        <h4
                          className={`text-sm font-bold leading-none ${headingText}`}
                        >
                          {course.title}
                        </h4>

                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {course.category}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:justify-end">
                      <Badge
                        variant="outline"
                        className={
                          course.premium
                            ? "border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                            : "border-emerald-300 bg-emerald-50 text-[10px] font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                        }
                      >
                        {course.premium ? "Premium" : "Gratis"}
                        {course.grade != null
                          ? ` • Kelas ${course.grade}`
                          : ""}
                      </Badge>

                      <Button
                        size="sm"
                        variant="outline"
                        className={`shrink-0 text-xs font-semibold ${outlineBtn}`}
                        onClick={() =>
                          navigate(
                            `/dashboard/courses/${course.id}`
                          )
                        }
                      >
                        Buka
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* BADGES */}

          <Card className="relative overflow-hidden rounded-3xl border border-emerald-300/50 bg-gradient-to-b from-emerald-100/70 via-white/85 to-white/85 shadow-[0_14px_40px_-26px_rgba(15,118,110,0.4)] dark:border-emerald-800/50 dark:from-emerald-950/50 dark:via-slate-900/80 dark:to-slate-900/80">
            <CardAccent tone="amber" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-300/25 blur-3xl dark:bg-amber-400/10"
            />

            <CardHeader className="relative flex flex-row items-center justify-between pb-2">
              <CardTitle
                className={`flex items-center gap-2 text-lg font-extrabold tracking-tight ${headingText}`}
              >
                <Trophy className="h-5 w-5 text-amber-400" />
                Badge & Gamifikasi
              </CardTitle>

              <Button
                variant="ghost"
                size="sm"
                asChild
                className={ghostLink}
              >
                <Link to="/dashboard/achievements">
                  Lihat Semua
                </Link>
              </Button>
            </CardHeader>

            <CardContent className="relative space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-amber-200/60 bg-white p-3.5 shadow-[0_12px_32px_-20px_rgba(245,158,11,0.5)] dark:border-amber-900/40 dark:bg-amber-950/25">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/15 text-amber-500">
                    <Zap className="h-5 w-5 fill-current" />
                  </div>

                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Total Akumulasi XP
                    </p>

                    <p className="text-base font-extrabold text-emerald-500">
                      +{totalXp} XP
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Badge Terbuka
                  </p>

                  <p
                    className={`text-base font-extrabold ${headingText}`}
                  >
                    {unlockedBadges.length}

                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      {" "}
                      / {totalBadgesCount}
                    </span>
                  </p>
                </div>
              </div>

              {streak && (
                <div className="rounded-2xl border border-orange-200/70 bg-white p-3.5 shadow-[0_12px_32px_-20px_rgba(249,115,22,0.55)] dark:border-orange-900/40 dark:bg-orange-950/25">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                          streak.currentStreak > 0
                            ? "border-orange-500/25 bg-orange-500/15 text-orange-500"
                            : "border-slate-300/40 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                        }`}
                      >
                        <Flame
                          className={`h-5 w-5 ${
                            streak.currentStreak > 0
                              ? "fill-current"
                              : ""
                          }`}
                        />
                      </div>

                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Streak Belajar
                        </p>

                        <p
                          className={`text-base font-extrabold ${headingText}`}
                        >
                          {streak.currentStreak} hari beruntun
                        </p>
                      </div>
                    </div>

                    {streak.longestStreak >
                      streak.currentStreak && (
                      <div className="text-right">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Terpanjang
                        </p>

                        <p
                          className={`text-base font-extrabold ${headingText}`}
                        >
                          {streak.longestStreak} hari
                        </p>
                      </div>
                    )}
                  </div>

                  <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {streak.todayDone
                      ? "Hebat! Kamu sudah belajar hari ini. Sampai jumpa besok, ya!"
                      : streak.currentStreak > 0
                        ? "Belajar hari ini supaya apimu tidak padam!"
                        : "Mulai streak pertamamu hari ini dengan menyelesaikan satu materi atau ujian!"}
                  </p>

                  <div
                    className="mt-3 flex items-end justify-between gap-1"
                    aria-label="Riwayat belajar 7 hari terakhir"
                  >
                    {streak.last7Days.map((done, index) => {
                      const dayLabels = [
                        "Min",
                        "Sen",
                        "Sel",
                        "Rab",
                        "Kam",
                        "Jum",
                        "Sab",
                      ];
                      const jakartaToday = new Date(
                        new Date().toLocaleString("en-US", {
                          timeZone: TIME_ZONE,
                        })
                      ).getDay();
                      const label =
                        dayLabels[
                          (jakartaToday - 6 + index + 7) % 7
                        ];
                      const isToday = index === 6;

                      return (
                        <div
                          key={index}
                          className="flex flex-1 flex-col items-center gap-1"
                        >
                          <span
                            className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-extrabold ${
                              done
                                ? "bg-emerald-500 text-white shadow-sm"
                                : "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
                            } ${
                              isToday
                                ? "ring-2 ring-orange-400 ring-offset-1 dark:ring-offset-slate-900"
                                : ""
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              "·"
                            )}
                          </span>

                          <span
                            className={`text-[10px] font-semibold ${
                              isToday
                                ? "text-orange-500"
                                : "text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {isToday ? "Hari ini" : label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {unlockedBadges.length === 0 ? (
                <div className="rounded-2xl border border-amber-200/60 bg-gradient-to-br from-amber-50 via-white to-amber-50/40 p-5 text-center dark:border-amber-900/40 dark:from-amber-950/40 dark:via-slate-900 dark:to-amber-950/20">
                  <Trophy className="mx-auto mb-2 h-8 w-8 text-amber-400" />

                  <p className="text-sm font-bold text-amber-700 dark:text-amber-300">
                    Badge segera hadir
                  </p>

                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Belum ada badge yang terbuka.
                    Selesaikan tantangan untuk memperoleh badge!
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {unlockedBadges
                    .slice(0, 4)
                    .map((badge) => (
                      <button
                        type="button"
                        key={badge.id}
                        onClick={() =>
                          navigate(
                            "/dashboard/achievements"
                          )
                        }
                        className="flex items-center gap-3 rounded-2xl border border-emerald-500/40 bg-white/80 p-3.5 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-500/80 hover:shadow-lg hover:shadow-emerald-900/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-slate-900/70 card-hover"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/20 text-emerald-500">
                          {getBadgeIcon(
                            badge.icon_name,
                            badge.category
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <h5
                              className={`truncate text-xs font-bold leading-snug ${headingText}`}
                            >
                              {badge.title}
                            </h5>

                            {rarityBadge(badge.rarity)}
                          </div>

                          <p className="mt-0.5 flex items-center gap-1 text-[11px] font-extrabold text-emerald-500">
                            <Zap className="h-3 w-3 fill-current" />
                            +{badge.xp_reward} XP
                          </p>
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT CONTENT */}

        <div className="space-y-6">
          {/* CALENDAR */}

          <Card className="card-premium">
            <CardAccent tone="teal" />

            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle
                className={`flex items-center gap-2 text-sm font-bold ${headingText}`}
              >
                <CalendarIcon className="h-4 w-4 text-teal-600 dark:text-emerald-400" />

                {currentMonth.toLocaleDateString(
                  "id-ID",
                  {
                    timeZone: TIME_ZONE,
                    month: "long",
                    year: "numeric",
                  }
                )}
              </CardTitle>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                  onClick={() => changeMonth(-1)}
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>

                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                  onClick={() => changeMonth(1)}
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {DAY_LABELS.map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 rounded-2xl bg-emerald-50/30 p-2 text-center text-xs font-semibold dark:bg-emerald-950/20">
                {Array.from({
                  length: monthInfo.firstDay,
                }).map((_, index) => (
                  <div
                    key={`empty-${index}`}
                    className="h-8 w-full"
                  />
                ))}

                {Array.from(
                  {
                    length: monthInfo.daysInMonth,
                  },
                  (_, index) => index + 1
                ).map((day) => {
                  const date = new Date(
                    currentMonth.getFullYear(),
                    currentMonth.getMonth(),
                    day
                  );

                  const dateKey =
                    getJakartaDateKey(date);

                  const isToday =
                    dateKey ===
                    getJakartaDateKey(new Date());

                  const isSelected =
                    dateKey === selectedDateKey;

                  const hasEvent = schedules.some(
                    (schedule) =>
                      schedule.dateStr === dateKey
                  );

                  return (
                    <button
                      type="button"
                      key={day}
                      onClick={() =>
                        setSelectedDate(date)
                      }
                      aria-label={`${day} ${currentMonth.toLocaleDateString(
                        "id-ID",
                        {
                          month: "long",
                          year: "numeric",
                        }
                      )}${
                        hasEvent
                          ? ", ada jadwal ujian"
                          : ""
                      }`}
                      className={`relative flex h-8 w-full items-center justify-center rounded-lg transition-all ${
                        isSelected
                          ? "scale-105 bg-gradient-to-br from-teal-700 to-emerald-500 font-black text-white shadow-md shadow-teal-700/30 dark:from-emerald-500 dark:to-teal-400 dark:text-slate-950"
                          : isToday
                            ? "border border-teal-400/50 bg-teal-100/70 font-bold text-teal-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200"
                            : "text-foreground hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50"
                      }`}
                    >
                      {day}

                      {hasEvent && (
                        <span
                          className={`absolute bottom-1 h-1 w-1 rounded-full ${
                            isSelected
                              ? "bg-emerald-300"
                              : "bg-emerald-500"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Terdapat jadwal ujian
                </p>
              </div>
            </CardContent>
          </Card>

          {/* UJIAN BERIKUTNYA UNTUKMU */}

          <Card className="card-premium">
            <CardAccent tone="teal" />

            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle
                  className={`text-lg font-extrabold tracking-tight ${headingText}`}
                >
                  Ujian Berikutnya untukmu
                </CardTitle>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {profile?.grade != null
                    ? `Paket ujian Kelas ${profile.grade} sesuai progresmu`
                    : "Sesuai progres belajarmu"}
                </p>
              </div>

              <Button
                variant="ghost"
                size="sm"
                asChild
                className={ghostLink}
              >
                <Link to="/dashboard/exams">
                  Semua
                </Link>
              </Button>
            </CardHeader>

            <CardContent className="space-y-3">
              {recommendedExam ? (
                <div className={`space-y-2 p-3.5 ${listItem}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h5
                      className={`text-sm font-bold leading-snug ${headingText}`}
                    >
                      {recommendedExam.title}
                    </h5>

                    {recommendedExam.premium && (
                      <Badge
                        variant="outline"
                        className="shrink-0 border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                      >
                        Premium
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs font-bold text-teal-700 dark:text-emerald-300">
                    {recommendationReason}
                  </p>

                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {recommendedExam.category}
                    {recommendedExam.total_questions
                      ? ` · ${recommendedExam.total_questions} soal`
                      : ""}
                    {recommendedExam.duration_minutes
                      ? ` · ${recommendedExam.duration_minutes} menit`
                      : ""}
                  </p>

                  <Button
                    asChild
                    size="sm"
                    className={`w-full gap-2 ${primaryBtn}`}
                  >
                    <Link
                      to={`/dashboard/exams/${recommendedExam.id}`}
                    >
                      <PlayCircle className="h-4 w-4" />
                      Kerjakan Sekarang
                    </Link>
                  </Button>
                </div>
              ) : nextUpcomingExam ? (
                <div className={`space-y-2 p-3.5 ${listItem}`}>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    Ujian berikutnya
                  </p>

                  <h5
                    className={`text-sm font-bold leading-snug ${headingText}`}
                  >
                    {nextUpcomingExam.title}
                  </h5>

                  <p className="text-xs font-bold text-teal-700 dark:text-emerald-300">
                    {formatCountdown(
                      nextUpcomingExam.start_time,
                      clockNow
                    )}
                  </p>

                  <p className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-emerald-500" />
                    {formatDate(nextUpcomingExam.start_time)} ·{" "}
                    {formatTime(nextUpcomingExam.start_time)} WIB
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-teal-300/70 bg-white/50 p-4 text-center dark:border-slate-700 dark:bg-slate-900/50">
                  <CalendarIcon className="mx-auto mb-2 h-6 w-6 text-slate-400 dark:text-slate-500" />

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {profile?.grade != null
                      ? "Belum ada paket ujian untuk kelasmu."
                      : "Lengkapi jenjang dan kelasmu dulu, lalu paket ujian yang sesuai akan tampil di sini."}
                  </p>
                </div>
              )}

              {classExamTotal > 0 && (
                <div className="space-y-1.5 px-0.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span>
                      Sudah dikerjakan {doneClassCount} dari{" "}
                      {classExamTotal} paket
                      {profile?.grade != null
                        ? ` Kelas ${profile.grade}`
                        : ""}
                    </span>
                    <span>{classExamProgress}%</span>
                  </div>

                  <Progress
                    value={classExamProgress}
                    aria-label={`Progres ujian ${classExamProgress}%`}
                  />
                </div>
              )}

              {selectedSchedules.length > 0 && (
                <div className="space-y-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Pada tanggal terpilih
                  </p>

                  {selectedSchedules.map((schedule) => (
                    <Link
                      key={schedule.id}
                      to={`/dashboard/exams/${schedule.id}`}
                      className={`block space-y-1 p-3 ${listItem}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h5
                          className={`text-sm font-bold leading-snug ${headingText}`}
                        >
                          {schedule.title}
                        </h5>

                        <Badge
                          variant="outline"
                          className={`shrink-0 text-[10px] ${getStatusClass(
                            schedule.status
                          )}`}
                        >
                          {getStatusLabel(schedule.status)}
                        </Badge>
                      </div>

                      <p className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <Clock className="h-3.5 w-3.5 text-emerald-500" />
                        {formatTime(schedule.start_time)} WIB
                        {schedule.end_time
                          ? ` - ${formatTime(schedule.end_time)} WIB`
                          : " - tanpa batas waktu"}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
