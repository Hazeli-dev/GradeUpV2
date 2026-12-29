import { useEffect, useState } from "react";
import {
  Award,
  BookOpenCheck,
  ClipboardList,
  Crown,
  Eye,
  Flame,
  Loader2,
  Mail,
  Sparkles,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ParentReportView,
  formatParentReportDate,
} from "@/components/shared/parent-report-view";
import {
  fetchAdminParentReportPreview,
  type ParentReport,
} from "@/services/parent-report.service";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Detail siswa untuk admin: satu panggilan RPC
// get_admin_student_detail(user_id). Tanpa data sensitif
// berlebih (tanpa kata sandi/token/alamat/telepon).

interface StudentDetail {
  profile: {
    id: string;
    display_name: string;
    email: string | null;
    role: string;
    plan: string | null;
    premium_until: string | null;
    premium_active: boolean;
    total_xp: number;
    all_time_xp: number;
    level: number;
    school: string | null;
    class: string | null;
    education_level: string | null;
    grade: number | null;
    registered_at: string | null;
  };
  current_streak: number;
  longest_streak: number;
  badges: {
    badge_id: string;
    title: string;
    rarity: string | null;
    earned_at: string | null;
  }[];
  lessons_completed: number;
  exams_taken: number;
  exam_avg_score: number | null;
  last_activity_at: string | null;
  recent: {
    kind: string;
    title: string;
    status: string | null;
    score: number | null;
    at: string;
  }[];
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StudentDetailDialog({
  userId,
  open,
  onOpenChange,
}: {
  userId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [detail, setDetail] = useState<StudentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preview, setPreview] = useState<ParentReport | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  async function openPreview() {
    if (!userId) return;
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewError(null);
    setPreview(null);
    try {
      const report = await fetchAdminParentReportPreview(userId);
      if (!report) {
        setPreviewError("Laporan siswa ini tidak ditemukan.");
      } else {
        setPreview(report);
      }
    } catch (err) {
      setPreviewError(
        err instanceof Error
          ? `Gagal memuat pratinjau laporan: ${err.message}`
          : "Gagal memuat pratinjau laporan."
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  useEffect(() => {
    if (!open || !userId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDetail(null);
    void (async () => {
      const { data, error: rpcError } = await supabase.rpc(
        "get_admin_student_detail",
        { p_user_id: userId },
      );
      if (cancelled) return;
      if (rpcError) {
        setError(
          /get_admin_student_detail|function/i.test(rpcError.message)
            ? "Detail siswa belum tersedia di database. Fungsi get_admin_student_detail belum diterapkan."
            : `Gagal memuat detail siswa: ${rpcError.message}`,
        );
      } else {
        setDetail(data as StudentDetail);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, userId]);

  const profile = detail?.profile;
  // Premium tanpa tanggal akhir = masa Premium dijeda:
  // 30 hari baru berjalan sejak login pertama siswa
  // (kohort tertahan verifikasi email). Bukan Gratis.
  const premiumPaused = Boolean(
    profile &&
      !profile.premium_active &&
      profile.plan === "Premium" &&
      !profile.premium_until
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border-emerald-200/70 dark:border-emerald-900/50 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg">
            {profile ? profile.display_name : "Detail Siswa"}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2">
            {profile?.email && (
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5" /> {profile.email}
              </span>
            )}
            {profile &&
              (profile.premium_active ? (
                <Badge className="gap-1 border-0 bg-amber-500 text-white">
                  <Crown className="h-3 w-3" />
                  Premium
                  {profile.premium_until
                    ? ` s/d ${formatDate(profile.premium_until)}`
                    : ""}
                </Badge>
              ) : premiumPaused ? (
                <Badge variant="warning" className="gap-1">
                  <Crown className="h-3 w-3" />
                  Premium Dijeda · 30 hari mulai login pertama
                </Badge>
              ) : (
                <Badge variant="outline">Gratis</Badge>
              ))}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Memuat detail siswa…
          </p>
        ) : error ? (
          <p className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            {error}
          </p>
        ) : detail && profile ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200/80 p-3 dark:border-slate-700/70">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5" /> XP Musim
                </p>
                <p className="mt-1 text-lg font-extrabold">
                  {profile.total_xp.toLocaleString("id-ID")}
                </p>
                <p className="text-xs text-muted-foreground">
                  Level {profile.level} · total{" "}
                  {profile.all_time_xp.toLocaleString("id-ID")} XP
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 p-3 dark:border-slate-700/70">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Flame className="h-3.5 w-3.5" /> Streak
                </p>
                <p className="mt-1 text-lg font-extrabold">
                  {detail.current_streak} hari
                </p>
                <p className="text-xs text-muted-foreground">
                  Terpanjang {detail.longest_streak} hari
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 p-3 dark:border-slate-700/70">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <BookOpenCheck className="h-3.5 w-3.5" /> Materi Selesai
                </p>
                <p className="mt-1 text-lg font-extrabold">
                  {detail.lessons_completed.toLocaleString("id-ID")}
                </p>
                <p className="text-xs text-muted-foreground">
                  Aktivitas terakhir {formatDate(detail.last_activity_at)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 p-3 dark:border-slate-700/70">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ClipboardList className="h-3.5 w-3.5" /> Ujian
                </p>
                <p className="mt-1 text-lg font-extrabold">
                  {detail.exams_taken.toLocaleString("id-ID")}
                </p>
                <p className="text-xs text-muted-foreground">
                  Rata-rata skor{" "}
                  {detail.exam_avg_score === null
                    ? "-"
                    : detail.exam_avg_score.toLocaleString("id-ID")}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full gap-2 sm:w-auto"
              onClick={() => void openPreview()}
            >
              <Eye className="h-4 w-4" />
              Pratinjau Laporan Orang Tua
            </Button>

            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p className="text-muted-foreground">
                Terdaftar:{" "}
                <span className="font-medium text-foreground">
                  {formatDate(profile.registered_at)}
                </span>
              </p>
              <p className="text-muted-foreground">
                Jenjang/Kelas:{" "}
                <span className="font-medium text-foreground">
                  {[profile.education_level, profile.class || profile.grade]
                    .filter(Boolean)
                    .join(" · ") || "-"}
                </span>
              </p>
              <p className="text-muted-foreground">
                Sekolah:{" "}
                <span className="font-medium text-foreground">
                  {profile.school || "-"}
                </span>
              </p>
              <p className="text-muted-foreground">
                Paket:{" "}
                <span className="font-medium text-foreground">
                  {premiumPaused
                    ? "Premium Dijeda (30 hari mulai login pertama)"
                    : profile.plan ||
                      (profile.premium_active ? "Premium" : "Gratis")}
                </span>
              </p>
            </div>

            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Award className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
                Badge ({detail.badges.length})
              </h3>
              {detail.badges.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  Belum ada badge yang terbuka.
                </p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {detail.badges.map((badge) => (
                    <li key={badge.badge_id}>
                      <Badge variant="outline" className="gap-1.5">
                        {badge.title}
                        {badge.rarity && (
                          <span className="text-muted-foreground">
                            {badge.rarity}
                          </span>
                        )}
                        <span className="text-muted-foreground">
                          {formatDate(badge.earned_at)}
                        </span>
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-sm font-bold">10 Aktivitas Terakhir</h3>
              {detail.recent.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  Belum ada aktivitas belajar atau ujian.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                  {detail.recent.map((item, index) => (
                    <li
                      key={`${item.at}-${index}`}
                      className="flex items-center justify-between gap-3 py-2 text-sm"
                    >
                      <span className="min-w-0">
                        <Badge variant="outline" className="mr-2">
                          {item.kind === "ujian" ? "Ujian" : "Materi"}
                        </Badge>
                        <span className="font-medium">{item.title}</span>
                        {item.score !== null && (
                          <span className="text-muted-foreground">
                            {" "}
                            · skor {item.score}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDateTime(item.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </DialogContent>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-3xl border-emerald-200/70 dark:border-emerald-900/50 sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-lg">
              Pratinjau Admin — Laporan Orang Tua
            </DialogTitle>
            <DialogDescription>
              Tampilan persis seperti yang dilihat orang tua dari tautan
              laporan. Token tautan tidak ditampilkan.
              {preview &&
                (preview.expiresAt
                  ? ` Tautan aktif siswa ini berlaku sampai ${formatParentReportDate(preview.expiresAt) ?? "-"}.`
                  : " Siswa ini belum punya tautan laporan aktif.")}
            </DialogDescription>
          </DialogHeader>

          {previewLoading ? (
            <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Memuat pratinjau
              laporan…
            </p>
          ) : previewError ? (
            <p className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              {previewError}
            </p>
          ) : preview ? (
            <div className="space-y-6">
              <ParentReportView report={preview} />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
