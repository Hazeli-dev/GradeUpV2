import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Megaphone,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Loader2,
  Search,
  Bell,
  Send,
  FileText,
  CalendarDays,
  Clock3,
  X,
  Eye,
  EyeOff,
  CalendarClock,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  CardGridSkeleton,
  EmptyState,
  ErrorState,
} from "@/components/shared/states";

import { supabase } from "@/lib/supabase";

type AnnouncementStatus = "Draft" | "Published";

type AnnouncementCategory =
  | "Umum"
  | "Akademik"
  | "Ujian"
  | "Sistem"
  | "Lainnya";

type PublishMode = "Draft" | "Now" | "Schedule";

interface Announcement {
  id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  status: AnnouncementStatus;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  // Target penerima; null/kosong = semua siswa. Kolom ini
  // ditambahkan SQL admin kelompok 3, jadi bisa belum ada.
  target_education_level?: string | null;
  target_grade?: number | null;
}

interface AnnouncementDraft {
  id?: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  scheduledAt: string;
  // "" = semua jenjang / semua kelas di jenjang itu.
  targetEducationLevel: string;
  targetGrade: string;
}

interface ReadStat {
  readCount: number;
  audienceCount: number;
}

// Jenjang dan kelas mengikuti pilihan profil siswa yang nyata
// (settings-page siswa): SD 1-6, SMP 7-9, SMA/SMK 10-12.
const EDUCATION_LEVELS = [
  { value: "SD", label: "SD / MI", grades: [1, 2, 3, 4, 5, 6] },
  { value: "SMP", label: "SMP / MTs", grades: [7, 8, 9] },
  { value: "SMA", label: "SMA / MA", grades: [10, 11, 12] },
  { value: "SMK", label: "SMK", grades: [10, 11, 12] },
] as const;

const targetLabel = (item: Announcement) => {
  if (!item.target_education_level) return "Semua siswa";
  return item.target_grade
    ? `${item.target_education_level} kelas ${item.target_grade}`
    : `Jenjang ${item.target_education_level}`;
};

const CATEGORIES: AnnouncementCategory[] = [
  "Umum",
  "Akademik",
  "Ujian",
  "Sistem",
  "Lainnya",
];

// =====================================================
// TAMPILAN (murni visual, tidak memengaruhi logika)
// =====================================================

const cardGlass =
  "relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80";

const headingText = "text-slate-950 dark:text-white";

const mutedText = "text-slate-600 dark:text-slate-300";

const mutedSoft = "text-slate-500 dark:text-slate-400";

const outlineBtn =
  "rounded-xl border-slate-300 text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800";

const primaryBtn =
  "rounded-xl bg-teal-700 font-bold text-white shadow-md shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400";

const nativeField =
  "rounded-xl border border-slate-300 bg-white/80 px-3 text-sm outline-none transition-colors focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-900/80 dark:focus:border-emerald-500 dark:focus:ring-emerald-500/20";

const inputField =
  "rounded-xl border-slate-300 bg-white/80 focus-visible:ring-teal-500/30 dark:border-slate-700 dark:bg-slate-900/80";

const statCard =
  "group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/85 shadow-[0_10px_30px_-22px_rgba(15,118,110,0.3)] backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/80 hover:shadow-[0_20px_44px_-24px_rgba(15,118,110,0.4)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-slate-700/70 dark:bg-slate-900/80 dark:hover:border-emerald-700/70";

const emptyBox =
  "relative overflow-hidden rounded-3xl border border-dashed border-teal-300/70 bg-white/60 px-4 py-10 backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/60";

/** Garis aksen tipis di tepi atas kartu. */
function CardAccent({ via = "via-emerald-400/70" }: { via?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-6 top-0 z-10 h-px bg-gradient-to-r from-transparent ${via} to-transparent`}
    />
  );
}

const getErrorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Terjadi kesalahan. Silakan coba kembali.";

// Mengubah ISO date menjadi format datetime-local sesuai zona waktu browser.
const toLocalDateTime = (value: string | null) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const offset = date.getTimezoneOffset() * 60000;

  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16);
};

// Mengambil waktu lokal saat ini untuk batas minimum jadwal.
const getLocalNow = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;

  return new Date(now.getTime() - offset)
    .toISOString()
    .slice(0, 16);
};

const formatDate = (value: string | null) => {
  if (!value) return "Belum diterbitkan";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Tanggal tidak valid";

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date) + " WIB";
};

const isScheduled = (item: Announcement) => {
  return (
    item.status === "Published" &&
    !!item.published_at &&
    new Date(item.published_at).getTime() > Date.now()
  );
};

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState<AnnouncementDraft | null>(null);
  const [removing, setRemoving] = useState<Announcement | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "Semua" | "Draft" | "Published" | "Terjadwal"
  >("Semua");

  const [formError, setFormError] = useState("");
  // Statistik dibaca per pengumuman dari RPC admin; null bila
  // RPC belum diterapkan di database.
  const [readStats, setReadStats] = useState<Record<
    string,
    ReadStat
  > | null>(null);
  // Kolom target sudah ada di database atau belum.
  const [targetAvailable, setTargetAvailable] = useState(true);

  // Mengambil pengumuman terbaru (dibatasi) + statistik dibaca.
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const baseColumns =
        "id, title, content, category, status, published_at, created_by, created_at, updated_at";

      // Coba dengan kolom target dulu; bila SQL kelompok 3
      // belum diterapkan, ulangi tanpa kolom itu supaya
      // halaman tetap berfungsi seperti sebelumnya.
      let result: {
        data: unknown;
        error: { message: string } | null;
      } = await supabase
        .from("announcements")
        .select(
          `${baseColumns}, target_education_level, target_grade`
        )
        .order("created_at", { ascending: false })
        .limit(200);

      if (result.error) {
        setTargetAvailable(false);
        result = await supabase
          .from("announcements")
          .select(baseColumns)
          .order("created_at", { ascending: false })
          .limit(200);
      } else {
        setTargetAvailable(true);
      }

      if (result.error) throw result.error;

      setItems((result.data ?? []) as Announcement[]);

      const { data: statsData, error: statsError } =
        await supabase.rpc("get_admin_announcement_read_stats");

      if (statsError || !Array.isArray(statsData)) {
        setReadStats(null);
      } else {
        const map: Record<string, ReadStat> = {};
        for (const row of statsData as Array<{
          announcement_id: string;
          read_count: number;
          audience_count: number;
        }>) {
          map[row.announcement_id] = {
            readCount: Number(row.read_count) || 0,
            audienceCount: Number(row.audience_count) || 0,
          };
        }
        setReadStats(map);
      }
    } catch (err) {
      console.error("Fetch announcements error:", err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // Statistik.
  const publishedCount = useMemo(
    () =>
      items.filter(
        (item) => item.status === "Published" && !isScheduled(item)
      ).length,
    [items]
  );

  const scheduledCount = useMemo(
    () => items.filter(isScheduled).length,
    [items]
  );

  const draftCount = useMemo(
    () => items.filter((item) => item.status === "Draft").length,
    [items]
  );

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("id-ID");

    return items.filter((item) => {
      const matchesSearch =
        !keyword ||
        [item.title, item.content, item.category].some((value) =>
          value.toLocaleLowerCase("id-ID").includes(keyword)
        );

      const scheduled = isScheduled(item);

      const matchesStatus =
        statusFilter === "Semua" ||
        (statusFilter === "Terjadwal" && scheduled) ||
        (statusFilter === "Draft" && item.status === "Draft") ||
        (statusFilter === "Published" &&
          item.status === "Published" &&
          !scheduled);

      return matchesSearch && matchesStatus;
    });
  }, [items, search, statusFilter]);

  // Form pengumuman baru.
  const openCreate = () => {
    setFormError("");

    setDraft({
      title: "",
      content: "",
      category: "Umum",
      scheduledAt: "",
      targetEducationLevel: "",
      targetGrade: "",
    });
  };

  // Form edit.
  const openEdit = (item: Announcement) => {
    setFormError("");

    setDraft({
      id: item.id,
      title: item.title,
      content: item.content,
      category: item.category,
      scheduledAt: toLocalDateTime(item.published_at),
      targetEducationLevel: item.target_education_level ?? "",
      targetGrade:
        item.target_grade != null ? String(item.target_grade) : "",
    });
  };

  // Menyimpan, menerbitkan, atau menjadwalkan pengumuman.
  const save = async (mode: PublishMode) => {
    if (!draft || saving) return;

    const title = draft.title.trim();
    const content = draft.content.trim();

    if (!title) {
      setFormError("Judul pengumuman wajib diisi.");
      return;
    }

    if (title.length < 5) {
      setFormError("Judul pengumuman minimal 5 karakter.");
      return;
    }

    if (!content) {
      setFormError("Isi pengumuman wajib diisi.");
      return;
    }

    if (mode !== "Draft" && content.length < 10) {
      setFormError("Isi pengumuman minimal 10 karakter sebelum diterbitkan.");
      return;
    }

    let publishedAt: string | null = null;

    if (mode === "Now") {
      publishedAt = new Date().toISOString();
    }

    if (mode === "Schedule") {
      if (!draft.scheduledAt) {
        setFormError("Silakan tentukan tanggal dan jam penerbitan.");
        return;
      }

      const selectedDate = new Date(draft.scheduledAt);

      if (Number.isNaN(selectedDate.getTime())) {
        setFormError("Tanggal dan waktu penerbitan tidak valid.");
        return;
      }

      if (selectedDate.getTime() <= Date.now()) {
        setFormError(
          "Jadwal penerbitan harus lebih dari waktu sekarang."
        );
        return;
      }

      publishedAt = selectedDate.toISOString();
    }

    setSaving(true);
    setFormError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error("Sesi admin tidak ditemukan. Silakan login kembali.");
      }

      const targetStatus: AnnouncementStatus =
        mode === "Draft" ? "Draft" : "Published";

      const targetEducationLevel =
        draft.targetEducationLevel || null;
      const targetGrade =
        targetEducationLevel && draft.targetGrade
          ? Number(draft.targetGrade)
          : null;

      if (
        !targetAvailable &&
        (targetEducationLevel || targetGrade)
      ) {
        setFormError(
          "Target jenjang/kelas belum tersedia di database. Terapkan SQL admin kelompok 3 dulu, atau pilih target Semua siswa."
        );
        setSaving(false);
        return;
      }

      const payload: Record<string, unknown> = {
        title,
        content,
        category: draft.category,
        status: targetStatus,
        published_at: publishedAt,
        updated_at: new Date().toISOString(),
      };

      // Hanya kirim kolom target bila kolomnya sudah ada,
      // supaya simpan pengumuman biasa tetap jalan sebelum
      // SQL diterapkan.
      if (targetAvailable) {
        payload.target_education_level = targetEducationLevel;
        payload.target_grade = targetGrade;
      }

      if (draft.id) {
        const { error: updateError } = await supabase
          .from("announcements")
          .update(payload)
          .eq("id", draft.id);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from("announcements")
          .insert({
            ...payload,
            created_by: authData.user.id,
          });

        if (insertError) throw insertError;
      }

      if (mode === "Draft") {
        toast.success("Draft pengumuman berhasil disimpan.");
      } else if (mode === "Now") {
        toast.success(
          targetEducationLevel
            ? `Pengumuman berhasil diterbitkan untuk ${targetEducationLevel}${targetGrade ? ` kelas ${targetGrade}` : ""}.`
            : "Pengumuman berhasil diterbitkan untuk semua siswa."
        );
      } else {
        toast.success(
          "Pengumuman berhasil dijadwalkan."
        );
      }

      setDraft(null);
      await fetchData();
    } catch (err) {
      console.error("Save announcement error:", err);
      toast.error("Gagal menyimpan pengumuman: " + getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Menarik publikasi (Published -> Draft) atau menerbitkan
  // draft sekarang (Draft -> Published).
  const changeStatus = async (item: Announcement) => {
    const publishing = item.status === "Draft";

    try {
      const { error: updateError } = await supabase
        .from("announcements")
        .update({
          status: publishing ? "Published" : "Draft",
          published_at: publishing
            ? new Date().toISOString()
            : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id);

      if (updateError) throw updateError;

      toast.success(
        publishing
          ? `Pengumuman berhasil diterbitkan untuk ${targetLabel(item).toLowerCase()}.`
          : isScheduled(item)
            ? "Jadwal penerbitan berhasil dibatalkan."
            : "Pengumuman berhasil ditarik dari publikasi."
      );

      await fetchData();
    } catch (err) {
      console.error("Change announcement status error:", err);
      toast.error("Gagal mengubah status: " + getErrorMessage(err));
    }
  };

  // Hapus pengumuman.
  const handleDelete = async () => {
    if (!removing) return;

    try {
      const { error: deleteError } = await supabase
        .from("announcements")
        .delete()
        .eq("id", removing.id);

      if (deleteError) throw deleteError;

      toast.success("Pengumuman berhasil dihapus.");
      setRemoving(null);
      await fetchData();
    } catch (err) {
      console.error("Delete announcement error:", err);
      toast.error("Gagal menghapus pengumuman: " + getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-7 pb-8">
      {/* HEADER */}
      <PageHeader
        title="Manajemen Pengumuman"
        description="Buat, terbitkan, dan jadwalkan informasi resmi GradeUp untuk semua siswa atau jenjang/kelas tertentu."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={fetchData}
              disabled={loading}
              className={`gap-2 ${outlineBtn}`}
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>

            <Button
              onClick={openCreate}
              className={`gap-2 ${primaryBtn}`}
            >
              <Plus className="h-4 w-4" />
              Buat Pengumuman
            </Button>
          </div>
        }
      />

      {/* HERO */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-emerald-300/50 bg-gradient-to-br from-emerald-100/90 via-white/80 to-teal-50/80 p-5 shadow-[0_20px_60px_-35px_rgba(15,118,110,0.45)] dark:border-emerald-800/50 dark:from-emerald-950/60 dark:via-slate-900/80 dark:to-slate-900/80 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-300/50 blur-3xl dark:bg-emerald-500/15" />
          <div className="absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-teal-300/50 blur-3xl dark:bg-teal-600/15" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(5,150,105,0.3)_1.2px,transparent_1.5px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_70%_80%_at_85%_20%,#000,transparent_75%)] dark:bg-[radial-gradient(rgba(110,231,183,0.2)_1.2px,transparent_1.5px)]" />
          <div className="absolute -right-10 -top-14 h-52 w-52 rounded-full border border-emerald-400/40 dark:border-emerald-400/10" />
          <div className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl space-y-3">
            <Badge
              variant="outline"
              className="border-teal-200/80 bg-teal-50 text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200"
            >
              <Megaphone className="mr-1.5 h-3 w-3 text-emerald-500" />
              KOMUNIKASI GRADEUP
            </Badge>

            <div className="space-y-1.5">
              <h2
                className={`text-xl font-extrabold tracking-[-0.035em] sm:text-2xl ${headingText}`}
              >
                Sampaikan Informasi kepada{" "}
                <span className="bg-gradient-to-r from-teal-700 to-emerald-500 bg-clip-text text-transparent dark:from-teal-300 dark:to-emerald-300">
                  Semua Siswa
                </span>
              </h2>

              <p
                className={`max-w-xl text-xs leading-relaxed sm:text-sm ${mutedText}`}
              >
                Buat pengumuman sekarang atau atur tanggal dan jam agar
                informasi tersedia otomatis pada waktu yang ditentukan.
              </p>
            </div>
          </div>

          <div className="hidden h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-700 to-emerald-500 text-white shadow-xl shadow-teal-700/25 ring-1 ring-inset ring-white/30 dark:from-emerald-500 dark:to-teal-400 dark:text-slate-950 sm:flex">
            <CalendarClock className="h-10 w-10" />
          </div>
        </div>
      </section>

      {/* STATISTIK */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className={statCard}>
          <CardAccent via="via-teal-400/70" />
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 transition-transform duration-300 group-hover:scale-105 dark:bg-emerald-950 dark:text-emerald-300">
              <FileText className="h-5 w-5" />
            </div>

            <div>
              <p
                className={`text-2xl font-extrabold tabular-nums ${headingText}`}
              >
                {loading ? "—" : items.length}
              </p>
              <p className={`text-xs ${mutedSoft}`}>
                Total pengumuman
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={statCard}>
          <CardAccent via="via-emerald-400/70" />
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 transition-transform duration-300 group-hover:scale-105 dark:text-emerald-400">
              <Send className="h-5 w-5" />
            </div>

            <div>
              <p
                className={`text-2xl font-extrabold tabular-nums ${headingText}`}
              >
                {loading ? "—" : publishedCount}
              </p>
              <p className={`text-xs ${mutedSoft}`}>
                Sudah diterbitkan
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={statCard}>
          <CardAccent via="via-blue-400/60" />
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 transition-transform duration-300 group-hover:scale-105 dark:text-blue-400">
              <CalendarClock className="h-5 w-5" />
            </div>

            <div>
              <p
                className={`text-2xl font-extrabold tabular-nums ${headingText}`}
              >
                {loading ? "—" : scheduledCount}
              </p>
              <p className={`text-xs ${mutedSoft}`}>
                Terjadwal
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={statCard}>
          <CardAccent via="via-amber-400/70" />
          <CardContent className="flex items-center gap-3 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 transition-transform duration-300 group-hover:scale-105 dark:text-amber-400">
              <Clock3 className="h-5 w-5" />
            </div>

            <div>
              <p
                className={`text-2xl font-extrabold tabular-nums ${headingText}`}
              >
                {loading ? "—" : draftCount}
              </p>
              <p className={`text-xs ${mutedSoft}`}>
                Masih berupa Draft
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* DAFTAR PENGUMUMAN */}
      <section className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h3
              className={`text-base font-extrabold tracking-tight ${headingText}`}
            >
              Daftar Pengumuman
            </h3>
            <p className={`text-xs ${mutedSoft}`}>
              Pantau pengumuman aktif, jadwal mendatang, dan draft.
            </p>
          </div>

          {!loading && !error && (
            <Badge variant="muted" className="w-fit">
              {filteredItems.length} pengumuman
            </Badge>
          )}
        </div>

        {/* PENCARIAN DAN FILTER */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-600 dark:text-emerald-400" />

            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari judul, isi, atau kategori pengumuman..."
              className={`h-11 pl-9 pr-10 ${inputField}`}
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Hapus pencarian"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:bg-emerald-50 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(
                event.target.value as
                  | "Semua"
                  | "Draft"
                  | "Published"
                  | "Terjadwal"
              )
            }
            className={`h-11 sm:w-48 ${nativeField}`}
            aria-label="Filter status pengumuman"
          >
            <option value="Semua">Semua Status</option>
            <option value="Published">Sudah Terbit</option>
            <option value="Terjadwal">Terjadwal</option>
            <option value="Draft">Draft</option>
          </select>
        </div>

        {/* KONTEN */}
        {loading ? (
          <CardGridSkeleton count={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={fetchData} />
        ) : items.length === 0 ? (
          <div className={emptyBox}>
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-teal-400/20 blur-3xl dark:bg-teal-500/10" />
            <div className="relative">
              <EmptyState
                title="Belum ada pengumuman"
                description="Buat pengumuman pertama untuk menyampaikan informasi kepada seluruh siswa GradeUp."
                action={
                  <Button
                    onClick={openCreate}
                    className={`gap-2 ${primaryBtn}`}
                  >
                    <Plus className="h-4 w-4" />
                    Buat Pengumuman
                  </Button>
                }
              />
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className={emptyBox}>
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-teal-400/20 blur-3xl dark:bg-teal-500/10" />
            <div className="relative">
              <EmptyState
                title="Pengumuman tidak ditemukan"
                description="Coba ubah kata kunci atau filter status."
                action={
                  <Button
                    variant="outline"
                    className={outlineBtn}
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("Semua");
                    }}
                  >
                    Reset Filter
                  </Button>
                }
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredItems.map((item) => {
              const scheduled = isScheduled(item);
              const isPublished =
                item.status === "Published" && !scheduled;

              return (
                <Card
                  key={item.id}
                  className={`${cardGlass} transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/80 hover:shadow-[0_22px_48px_-26px_rgba(15,118,110,0.4)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:hover:border-emerald-700/70`}
                >
                  <CardAccent
                    via={
                      isPublished
                        ? "via-emerald-400/70"
                        : scheduled
                          ? "via-blue-400/60"
                          : "via-amber-400/70"
                    }
                  />

                  <CardContent className="space-y-4 p-5">
                    {/* IDENTITAS */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                            isPublished
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : scheduled
                                ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {scheduled ? (
                            <CalendarClock className="h-5 w-5" />
                          ) : (
                            <Megaphone className="h-5 w-5" />
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <h4
                            className={`font-bold tracking-tight ${headingText}`}
                          >
                            {item.title}
                          </h4>

                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline">{item.category}</Badge>

                            <Badge variant="outline">
                              <Bell className="mr-1 h-3 w-3" />
                              {targetLabel(item)}
                            </Badge>

                            {scheduled ? (
                              <Badge variant="outline" className="border-blue-500/30 text-blue-600 dark:text-blue-400">
                                <CalendarClock className="mr-1 h-3 w-3" />
                                Terjadwal
                              </Badge>
                            ) : isPublished ? (
                              <Badge variant="success">
                                <Eye className="mr-1 h-3 w-3" />
                                Published
                              </Badge>
                            ) : (
                              <Badge variant="warning">
                                <FileText className="mr-1 h-3 w-3" />
                                Draft
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div
                        className={`flex items-center gap-1.5 text-[11px] sm:shrink-0 ${mutedSoft}`}
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                        <span>
                          {scheduled
                            ? `Terbit ${formatDate(item.published_at)}`
                            : isPublished
                              ? formatDate(item.published_at)
                              : `Dibuat ${formatDate(item.created_at)}`}
                        </span>
                      </div>
                    </div>

                    {/* ISI */}
                    <p
                      className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${mutedText}`}
                    >
                      {item.content.length > 320
                        ? `${item.content.slice(0, 320)}...`
                        : item.content}
                    </p>

                    {/* INFORMASI STATUS */}
                    {scheduled && (
                      <div className="flex items-center gap-2 rounded-2xl bg-blue-500/5 px-3 py-2 text-xs text-blue-700 dark:text-blue-300">
                        <Clock3 className="h-4 w-4 shrink-0" />
                        Pengumuman akan tersedia otomatis pada jadwal yang
                        ditentukan.
                      </div>
                    )}

                    {isPublished && (
                      <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/5 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                        <Bell className="h-4 w-4 shrink-0" />
                        <span>
                          Tersedia untuk {targetLabel(item).toLowerCase()}.
                          {readStats?.[item.id]
                            ? ` Dibaca ${readStats[item.id].readCount} dari ${readStats[item.id].audienceCount} siswa sasaran${
                                readStats[item.id].audienceCount > 0
                                  ? ` (${Math.round(
                                      (readStats[item.id].readCount /
                                        readStats[item.id]
                                          .audienceCount) *
                                        100
                                    )}%)`
                                  : ""
                              }.`
                            : " Statistik dibaca belum tersedia di database."}
                        </span>
                      </div>
                    )}

                    {/* AKSI */}
                    <div className="flex flex-wrap gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEdit(item)}
                        className={`gap-1.5 ${outlineBtn}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>

                      <Button
                        size="sm"
                        variant={item.status === "Published" ? "outline" : "default"}
                        onClick={() => void changeStatus(item)}
                        className={`gap-1.5 ${
                          item.status === "Published"
                            ? outlineBtn
                            : primaryBtn
                        }`}
                      >
                        {item.status === "Published" ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            {scheduled ? "Batalkan Jadwal" : "Tarik Publikasi"}
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            Terbitkan Sekarang
                          </>
                        )}
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRemoving(item)}
                        className="gap-1.5 rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* FORM TAMBAH / EDIT */}
      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setDraft(null);
            setFormError("");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border-emerald-200/70 dark:border-emerald-900/50 sm:max-w-xl">
          {draft && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent"
              />

              <DialogHeader>
                <DialogTitle className="text-lg">
                  {draft.id ? "Edit Pengumuman" : "Buat Pengumuman"}
                </DialogTitle>

                <DialogDescription>
                  Buat informasi untuk siswa dan tentukan target serta
                  kapan pengumuman akan tersedia.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-2">
                {/* JUDUL */}
                <div className="space-y-2">
                  <Label htmlFor="announcement-title">
                    Judul Pengumuman <span className="text-destructive">*</span>
                  </Label>

                  <Input
                    id="announcement-title"
                    value={draft.title}
                    onChange={(event) => {
                      setDraft({ ...draft, title: event.target.value });
                      setFormError("");
                    }}
                    placeholder="Contoh: Informasi Jadwal Tryout Nasional"
                    maxLength={120}
                    disabled={saving}
                    className={inputField}
                  />

                  <p
                    className={`text-right text-[10px] ${mutedSoft}`}
                  >
                    {draft.title.length}/120 karakter
                  </p>
                </div>

                {/* KATEGORI */}
                <div className="space-y-2">
                  <Label htmlFor="announcement-category">Kategori</Label>

                  <select
                    id="announcement-category"
                    value={draft.category}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        category: event.target.value as AnnouncementCategory,
                      })
                    }
                    disabled={saving}
                    className={`h-11 w-full disabled:opacity-60 ${nativeField}`}
                  >
                    {CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ISI */}
                <div className="space-y-2">
                  <Label htmlFor="announcement-content">
                    Isi Pengumuman <span className="text-destructive">*</span>
                  </Label>

                  <Textarea
                    id="announcement-content"
                    value={draft.content}
                    onChange={(event) => {
                      setDraft({ ...draft, content: event.target.value });
                      setFormError("");
                    }}
                    placeholder="Tuliskan informasi yang ingin disampaikan kepada siswa..."
                    rows={8}
                    maxLength={10000}
                    disabled={saving}
                    className={`resize-y ${inputField}`}
                  />

                  <p
                    className={`text-right text-[10px] ${mutedSoft}`}
                  >
                    {draft.content.length}/10.000 karakter
                  </p>
                </div>

                {/* JADWAL PENERBITAN */}
                <div className="space-y-3 rounded-2xl border border-blue-200/70 bg-gradient-to-br from-blue-50/70 to-transparent p-4 dark:border-blue-900/50 dark:from-blue-950/30">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                      <CalendarClock className="h-5 w-5" />
                    </div>

                    <div>
                      <p className={`text-sm font-bold ${headingText}`}>
                        Jadwal Penerbitan
                      </p>
                      <p
                        className={`mt-1 text-xs leading-relaxed ${mutedSoft}`}
                      >
                        Tentukan kapan pengumuman tersedia untuk seluruh siswa.
                        Kosongkan jika ingin menerbitkan sekarang.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="announcement-schedule">
                      Tanggal dan Jam Terbit
                    </Label>

                    <Input
                      id="announcement-schedule"
                      type="datetime-local"
                      value={draft.scheduledAt}
                      min={getLocalNow()}
                      onChange={(event) => {
                        setDraft({
                          ...draft,
                          scheduledAt: event.target.value,
                        });
                        setFormError("");
                      }}
                      disabled={saving}
                      className={`h-11 ${inputField}`}
                    />

                    <p
                      className={`text-[11px] leading-relaxed ${mutedSoft}`}
                    >
                      Zona waktu mengikuti pengaturan perangkat admin.
                      Jadwal ditampilkan dalam WIB (Asia/Jakarta).
                    </p>
                  </div>

                  {draft.scheduledAt && (
                    <div className="flex items-center gap-2 rounded-xl bg-blue-500/5 px-3 py-2 text-xs text-blue-700 dark:text-blue-300">
                      <Clock3 className="h-4 w-4 shrink-0" />
                      Jadwal:{" "}
                      {formatDate(new Date(draft.scheduledAt).toISOString())}
                    </div>
                  )}
                </div>

                {/* TARGET PENERIMA */}
                <div className="space-y-3 rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-transparent p-4 dark:border-emerald-900/50 dark:from-emerald-950/30">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-teal-700 dark:text-emerald-300">
                      <Bell className="h-5 w-5" />
                    </div>

                    <div>
                      <p className={`text-sm font-bold ${headingText}`}>
                        Target Penerima
                      </p>
                      <p
                        className={`mt-1 text-xs leading-relaxed ${mutedSoft}`}
                      >
                        Semua siswa, atau khusus jenjang dan kelas
                        tertentu. Siswa yang jenjang/kelasnya belum
                        diisi di profil hanya menerima pengumuman
                        untuk semua siswa.
                      </p>
                    </div>
                  </div>

                  {!targetAvailable && (
                    <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                      Target jenjang/kelas belum tersedia di
                      database (SQL admin kelompok 3 belum
                      diterapkan). Pengumuman saat ini hanya bisa
                      untuk semua siswa.
                    </p>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="announcement-target-level">
                        Jenjang
                      </Label>
                      <select
                        id="announcement-target-level"
                        value={draft.targetEducationLevel}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            targetEducationLevel: event.target.value,
                            targetGrade: "",
                          })
                        }
                        disabled={saving || !targetAvailable}
                        className={`h-11 w-full disabled:opacity-60 ${nativeField}`}
                      >
                        <option value="">Semua siswa</option>
                        {EDUCATION_LEVELS.map((level) => (
                          <option key={level.value} value={level.value}>
                            {level.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="announcement-target-grade">
                        Kelas
                      </Label>
                      <select
                        id="announcement-target-grade"
                        value={draft.targetGrade}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            targetGrade: event.target.value,
                          })
                        }
                        disabled={
                          saving ||
                          !targetAvailable ||
                          !draft.targetEducationLevel
                        }
                        className={`h-11 w-full disabled:opacity-60 ${nativeField}`}
                      >
                        <option value="">
                          {draft.targetEducationLevel
                            ? `Semua kelas ${draft.targetEducationLevel}`
                            : "Pilih jenjang dulu"}
                        </option>
                        {(
                          EDUCATION_LEVELS.find(
                            (level) =>
                              level.value ===
                              draft.targetEducationLevel
                          )?.grades ?? []
                        ).map((grade) => (
                          <option key={grade} value={String(grade)}>
                            Kelas {grade}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {formError && (
                  <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {formError}
                  </p>
                )}
              </div>

              {/* TOMBOL SIMPAN */}
              <DialogFooter className="flex-col gap-2 sm:flex-row sm:gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setDraft(null);
                    setFormError("");
                  }}
                  disabled={saving}
                  className={outlineBtn}
                >
                  Batal
                </Button>

                <Button
                  variant="soft"
                  onClick={() => void save("Draft")}
                  disabled={saving}
                  className="gap-2 rounded-xl"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Draft
                </Button>

                {draft.scheduledAt ? (
                  <Button
                    onClick={() => void save("Schedule")}
                    disabled={saving}
                    className={`gap-2 ${primaryBtn}`}
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CalendarClock className="h-4 w-4" />
                    )}
                    Jadwalkan
                  </Button>
                ) : (
                  <Button
                    onClick={() => void save("Now")}
                    disabled={saving}
                    className={`gap-2 ${primaryBtn}`}
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Terbitkan Sekarang
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* KONFIRMASI HAPUS */}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Hapus pengumuman?"
        description={`Pengumuman "${removing?.title ?? ""}" akan dihapus permanen. Riwayat baca pengumuman tersebut juga akan ikut terhapus. Tindakan ini tidak dapat dibatalkan.`}
        destructive
        confirmLabel="Hapus Permanen"
        onConfirm={handleDelete}
      />
    </div>
  );
}
