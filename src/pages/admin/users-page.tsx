import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  Shield,
  Crown,
  UserCheck,
  Calendar,
  Sliders,
  RefreshCw,
  Loader2,
  AlertCircle,
  Users,
  UserRound,
  CheckCircle2,
  Clock3,
  X,
  Sparkles,
  Mail,
  ArrowUpRight,
  Download,
  Eye,
  Trash2,
  TriangleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/lib/supabase";
import { lazyWithReload } from "@/lib/chunk-reload";

// Dialog detail hanya dimuat saat admin membuka detail siswa.
const StudentDetailDialog = lazyWithReload(() =>
  import("@/components/admin/student-detail-dialog").then((m) => ({
    default: m.StudentDetailDialog,
  }))
);
import { csvDateStamp, downloadCsv } from "@/lib/csv-export";
import { toast } from "sonner";

interface UserProfile {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  plan: string | null;
  is_premium: boolean;
  premium_until: string | null;
  created_at: string | null;
  // Dari RPC get_admin_users_page: siswa yang belum memiliki
  // aktivitas belajar, pengerjaan ujian, maupun checkpoint
  // pelajaran sama sekali, beserta umur akun sejak daftar (hari).
  never_started?: boolean;
  account_age_days?: number | null;
}

type DurationUnit = "days" | "months" | "years" | "custom";

// =====================================================
// TAMPILAN (murni visual, tidak memengaruhi logika)
// =====================================================

const cardGlass =
  "relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80";

const headingText = "text-slate-950 dark:text-white";

const mutedSoft = "text-slate-500 dark:text-slate-400";

const outlineBtn =
  "rounded-xl border-slate-300 text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-slate-800";

const primaryBtn =
  "rounded-xl bg-teal-700 font-bold text-white shadow-md shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400";

const statCard =
  "group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/85 p-4 shadow-[0_10px_30px_-22px_rgba(15,118,110,0.3)] backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300/80 hover:shadow-[0_20px_44px_-24px_rgba(15,118,110,0.4)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-slate-700/70 dark:bg-slate-900/80 dark:hover:border-emerald-700/70 md:p-5";

/** Garis aksen tipis di tepi atas kartu. */
function CardAccent({ via = "via-emerald-400/70" }: { via?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-6 top-0 z-10 h-px bg-gradient-to-r from-transparent ${via} to-transparent`}
    />
  );
}

function isPremiumActive(user: UserProfile): boolean {
  if (user.role === "admin") return false;
  if (user.plan !== "Premium" || !user.is_premium || !user.premium_until) return false;

  const expiry = new Date(user.premium_until).getTime();

  return Number.isFinite(expiry) && expiry > Date.now();
}

type PremiumFilter =
  | "all"
  | "premium"
  | "free"
  | "paused"
  | "le7"
  | "d8_30"
  | "m1_3"
  | "gt3m";

const PREMIUM_FILTER_OPTIONS: Array<{
  value: PremiumFilter;
  label: string;
  fileSlug: string;
}> = [
  { value: "all", label: "Semua Status", fileSlug: "semua" },
  { value: "premium", label: "Premium Aktif", fileSlug: "premium-aktif" },
  { value: "free", label: "Free", fileSlug: "free" },
  { value: "paused", label: "Premium Dijeda", fileSlug: "premium-dijeda" },
  { value: "le7", label: "Sisa ≤7 Hari", fileSlug: "sisa-7-hari" },
  { value: "d8_30", label: "Sisa 8–30 Hari", fileSlug: "sisa-8-30-hari" },
  { value: "m1_3", label: "Sisa 1–3 Bulan", fileSlug: "sisa-1-3-bulan" },
  { value: "gt3m", label: "Sisa >3 Bulan", fileSlug: "sisa-lebih-3-bulan" },
];

function getInitials(name: string | null, email: string | null) {
  const value = name?.trim() || email?.trim() || "U";

  return value
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function getErrorMessage(error: any): string {
  return (
    error?.message ||
    error?.details ||
    error?.hint ||
    "Terjadi kesalahan yang tidak diketahui."
  );
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [neverStartedOnly, setNeverStartedOnly] = useState(false);
  const [premiumFilter, setPremiumFilter] =
    useState<PremiumFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;
  const [totalCount, setTotalCount] = useState(0);
  const [stats, setStats] = useState({
    total: 0,
    premium: 0,
    free: 0,
    admin: 0,
    neverStarted: 0,
    neverStartedOver7d: 0,
    neverStartedOver30d: 0,
    premiumPaused: 0,
    premiumLe7: 0,
    premium8To30: 0,
    premium1To3Months: 0,
    premiumOver3Months: 0,
  });

  const [selectedUser, setSelectedUser] =
    useState<UserProfile | null>(null);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [detailUserId, setDetailUserId] = useState<string | null>(null);
  const [deleteUser, setDeleteUser] = useState<UserProfile | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [durationUnit, setDurationUnit] =
    useState<DurationUnit>("months");
  const [durationValue, setDurationValue] = useState(1);
  const [customDate, setCustomDate] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  // Pemeriksaan sesi/profil admin cukup sekali per kunjungan
  // halaman. Penjaga keamanan sebenarnya tetap RPC admin di server.
  const adminVerifiedRef = useRef(false);

  // =====================================================
  // AMBIL DATA PENGGUNA (paginasi + pencarian server)
  // =====================================================

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      300
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, neverStartedOnly, premiumFilter]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    try {
      if (!adminVerifiedRef.current) {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        if (!session) {
          setCurrentUserId(null);
          setUsers([]);
          setTotalCount(0);
          setErrorMessage(
            "Sesi login tidak ditemukan. Silakan login kembali."
          );
          return;
        }

        setCurrentUserId(session.user.id);

        const { data: currentProfile, error: profileError } =
          await supabase
            .from("profiles")
            .select("id, role")
            .eq("id", session.user.id)
            .maybeSingle();

        if (profileError) throw profileError;

        if (currentProfile?.role !== "admin") {
          setUsers([]);
          setTotalCount(0);
          setErrorMessage(
            "Akun ini tidak memiliki hak akses administrator."
          );
          return;
        }

        adminVerifiedRef.current = true;
      }

      // Satu RPC admin untuk baris halaman aktif + statistik:
      // penanda belum pernah belajar dan umur akun dihitung di
      // server dari data aktivitas yang sudah ada, tanpa tabel baru.
      // Filter aktif mengurutkan dari yang paling lama terdaftar
      // agar siswa yang paling perlu dipantau tampil di atas.
      const keyword = debouncedSearch
        .replace(/[%_,()\\]/g, " ")
        .trim();
      const { data: result, error: rpcError } = await supabase.rpc(
        "get_admin_users_page",
        {
          p_search: keyword || null,
          p_never_started_only: neverStartedOnly,
          p_premium_filter: premiumFilter,
          p_limit: pageSize,
          p_offset: (currentPage - 1) * pageSize,
        }
      );
      if (rpcError) throw rpcError;

      const payload = (result ?? {}) as {
        total_matching?: number;
        stats?: {
          total?: number;
          premium?: number;
          admin?: number;
          never_started?: number;
          never_started_over_7d?: number;
          never_started_over_30d?: number;
          premium_paused?: number;
          free?: number;
          premium_le7?: number;
          premium_8_30?: number;
          premium_1_3m?: number;
          premium_gt3m?: number;
        };
        users?: UserProfile[];
      };
      const total = payload.stats?.total ?? 0;
      const premium = payload.stats?.premium ?? 0;
      const admin = payload.stats?.admin ?? 0;

      setUsers(payload.users ?? []);
      setTotalCount(payload.total_matching ?? 0);
      setStats({
        total,
        premium,
        // Definisi kanonik sama dengan Overview/Laporan:
        // Free = bukan admin, bukan Premium aktif, dan bukan
        // Premium Dijeda. Dihitung server dalam RPC yang sama.
        free:
          payload.stats?.free ??
          Math.max(
            0,
            total -
              admin -
              premium -
              (payload.stats?.premium_paused ?? 0)
          ),
        admin,
        neverStarted: payload.stats?.never_started ?? 0,
        neverStartedOver7d:
          payload.stats?.never_started_over_7d ?? 0,
        neverStartedOver30d:
          payload.stats?.never_started_over_30d ?? 0,
        premiumPaused: payload.stats?.premium_paused ?? 0,
        premiumLe7: payload.stats?.premium_le7 ?? 0,
        premium8To30: payload.stats?.premium_8_30 ?? 0,
        premium1To3Months: payload.stats?.premium_1_3m ?? 0,
        premiumOver3Months: payload.stats?.premium_gt3m ?? 0,
      });
      setErrorMessage("");
    } catch (error: any) {
      setUsers([]);
      setTotalCount(0);
      setErrorMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [currentPage, debouncedSearch, neverStartedOnly, premiumFilter]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  useEffect(() => {
    if (totalCount > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalCount, totalPages]);

  // =====================================================
  // STATISTIK DAN PENCARIAN
  // =====================================================

  // Baris halaman aktif dari server; angka ringkasan dari
  // hitungan server (stats), bukan panjang array.
  const filteredUsers = users;

  const premiumFilterCounts: Record<PremiumFilter, number> = {
    all: stats.total,
    premium: stats.premium,
    free: stats.free,
    paused: stats.premiumPaused,
    le7: stats.premiumLe7,
    d8_30: stats.premium8To30,
    m1_3: stats.premium1To3Months,
    gt3m: stats.premiumOver3Months,
  };
  const activePremiumFilterLabel =
    PREMIUM_FILTER_OPTIONS.find(
      (option) => option.value === premiumFilter
    )?.label ?? "Semua Status";

  // =====================================================
  // PENGATURAN PREMIUM
  // =====================================================


  // Ekspor CSV pengguna: diambil bertahap dari RPC admin yang sama
  // dengan daftar (mengikuti pencarian dan filter yang sedang
  // tampil), dibatasi 5.000 baris dengan keterangan jujur bila
  // terpotong.
  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const batchSize = 200;
      const maxRows = 5000;
      const rows: unknown[][] = [];
      let total = 0;
      const keyword = debouncedSearch
        .replace(/[%_,()\\]/g, " ")
        .trim();
      for (let from = 0; from < maxRows; from += batchSize) {
        const { data: result, error } = await supabase.rpc(
          "get_admin_users_page",
          {
            p_search: keyword || null,
            p_never_started_only: neverStartedOnly,
            p_premium_filter: premiumFilter,
            p_limit: batchSize,
            p_offset: from,
          }
        );
        if (error) throw error;
        const payload = (result ?? {}) as {
          total_matching?: number;
          users?: Array<Record<string, any>>;
        };
        total = payload.total_matching ?? total;
        const batch = payload.users ?? [];
        for (const user of batch) {
          rows.push([
            user.full_name || user.name || "",
            user.email || "",
            user.role,
            user.plan || "",
            user.is_premium ? "ya" : "tidak",
            user.premium_until ||
              (user.is_premium
                ? "Premium Dijeda (30 hari mulai login pertama)"
                : ""),
            user.total_xp ?? 0,
            user.all_time_xp ?? 0,
            user.level ?? "",
            user.education_level || "",
            user.grade ?? user.class ?? "",
            user.school || "",
            user.created_at || "",
            user.account_age_days ?? "",
            user.never_started ? "ya" : "tidak",
          ]);
        }
        if (batch.length < batchSize) break;
      }
      const premiumSlug =
        PREMIUM_FILTER_OPTIONS.find(
          (option) => option.value === premiumFilter
        )?.fileSlug ?? "semua";
      downloadCsv(
        neverStartedOnly && premiumFilter !== "all"
          ? `gradeup-siswa-belum-pernah-belajar-${premiumSlug}-${csvDateStamp()}.csv`
          : neverStartedOnly
            ? `gradeup-siswa-belum-pernah-belajar-${csvDateStamp()}.csv`
            : premiumFilter !== "all"
              ? `gradeup-pengguna-${premiumSlug}-${csvDateStamp()}.csv`
              : `gradeup-pengguna-${csvDateStamp()}.csv`,
        [
          "Nama", "Email", "Role", "Paket", "Premium", "Premium Sampai",
          "XP Musim", "XP Sepanjang Masa", "Level", "Jenjang",
          "Kelas", "Sekolah", "Terdaftar", "Umur Akun (hari)",
          "Belum Pernah Belajar",
        ],
        rows,
      );
      toast.success(
        total > rows.length
          ? `CSV terunduh ${rows.length} dari ${total} pengguna (batas ekspor 5.000). Persempit pencarian untuk sisanya.`
          : `CSV ${rows.length} pengguna berhasil diunduh.`,
      );
    } catch (error: any) {
      toast.error(`Gagal mengekspor CSV: ${getErrorMessage(error)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleOpenSetting = (user: UserProfile) => {
    if (user.role === "admin") return;

    setSelectedUser(user);
    setDurationUnit("months");
    setDurationValue(1);
    setCustomDate("");
    setErrorMessage("");
    setIsDialogOpen(true);
  };

  const calculateExpiryDate = (): string | null => {
    if (durationUnit === "custom") {
      if (!customDate) return null;

      const [year, month, day] = customDate
        .split("-")
        .map(Number);

      const selectedDate = new Date(
        year,
        month - 1,
        day,
        23,
        59,
        59,
        999
      );

      if (
        selectedDate.getFullYear() !== year ||
        selectedDate.getMonth() !== month - 1 ||
        selectedDate.getDate() !== day ||
        selectedDate <= new Date()
      ) {
        return null;
      }

      return selectedDate.toISOString();
    }

    if (!Number.isInteger(durationValue) || durationValue < 1) {
      return null;
    }

    const targetDate = new Date();

    if (durationUnit === "days") {
      targetDate.setDate(
        targetDate.getDate() + durationValue
      );
    } else if (durationUnit === "months") {
      const originalDay = targetDate.getDate();

      targetDate.setDate(1);
      targetDate.setMonth(
        targetDate.getMonth() + durationValue
      );

      const lastDay = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth() + 1,
        0
      ).getDate();

      targetDate.setDate(Math.min(originalDay, lastDay));
    } else if (durationUnit === "years") {
      const originalMonth = targetDate.getMonth();
      const originalDay = targetDate.getDate();

      targetDate.setDate(1);
      targetDate.setFullYear(
        targetDate.getFullYear() + durationValue
      );
      targetDate.setMonth(originalMonth);

      const lastDay = new Date(
        targetDate.getFullYear(),
        originalMonth + 1,
        0
      ).getDate();

      targetDate.setDate(Math.min(originalDay, lastDay));
    }

    return targetDate.toISOString();
  };

  // =====================================================
  // AKTIVASI PREMIUM
  // =====================================================

  const handleSavePremium = async () => {
    if (!selectedUser || saving || selectedUser.role === "admin") {
      return;
    }

    setErrorMessage("");

    const formattedDate = calculateExpiryDate();

    if (!formattedDate) {
      setErrorMessage(
        durationUnit === "custom"
          ? "Pilih tanggal berakhir Premium yang valid dan masih di masa depan."
          : "Jumlah durasi harus berupa bilangan bulat minimal 1."
      );
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.rpc(
        "admin_set_user_premium",
        {
          target_user_id: selectedUser.id,
          premium_status: true,
          expiry_date: formattedDate,
        }
      );

      if (error) {
        console.error("GAGAL MENGAKTIFKAN PREMIUM:", error);
        throw error;
      }

      setIsDialogOpen(false);
      setSelectedUser(null);

      await fetchUsers();

      window.alert("Akses Premium berhasil diaktifkan.");
    } catch (error: any) {
      console.error("PREMIUM ACTIVATION ERROR:", error);

      setErrorMessage(
        "Gagal mengaktifkan Premium: " +
          getErrorMessage(error)
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // PENCABUTAN PREMIUM
  // =====================================================

  const handleRevokePremium = async () => {
    if (!selectedUser || saving || selectedUser.role === "admin") {
      return;
    }

    const confirmed = window.confirm(
      `Cabut akses Premium untuk ${
        selectedUser.full_name ||
        selectedUser.email ||
        "pengguna ini"
      }?`
    );

    if (!confirmed) return;

    setErrorMessage("");
    setSaving(true);

    try {
      const { error } = await supabase.rpc(
        "admin_set_user_premium",
        {
          target_user_id: selectedUser.id,
          premium_status: false,
          expiry_date: null,
        }
      );

      if (error) {
        console.error("GAGAL MENCABUT PREMIUM:", error);
        throw error;
      }

      setIsDialogOpen(false);
      setSelectedUser(null);

      await fetchUsers();

      window.alert("Akses Premium berhasil dicabut.");
    } catch (error: any) {
      console.error("PREMIUM REVOKE ERROR:", error);

      setErrorMessage(
        "Gagal mencabut Premium: " +
          getErrorMessage(error)
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // UBAH ROLE PENGGUNA
  // =====================================================

  const handleUpdateRole = async (user: UserProfile) => {
    if (saving || loading) return;

    // Cegah admin mengubah role akunnya sendiri.
    if (user.id === currentUserId) {
      window.alert(
        "Role akun yang sedang digunakan tidak dapat diubah."
      );
      return;
    }

    const newRole = user.role === "admin" ? "student" : "admin";

    const userName =
      user.full_name || user.email || "pengguna ini";

    const confirmed = window.confirm(
      newRole === "admin"
        ? `Jadikan ${userName} sebagai administrator GradeUp? Pengguna akan mendapatkan hak akses admin.`
        : `Ubah ${userName} menjadi siswa? Hak akses administrator akan dicabut.`
    );

    if (!confirmed) return;

    setSaving(true);
    setErrorMessage("");

    try {
      const { error } = await supabase.rpc(
        "admin_update_user_role",
        {
          p_target_user_id: user.id,
          p_new_role: newRole,
        }
      );

      if (error) {
        console.error("GAGAL MENGUBAH ROLE:", error);
        throw error;
      }

      await fetchUsers();

      window.alert(
        newRole === "admin"
          ? "Role berhasil diubah menjadi Admin."
          : "Role berhasil diubah menjadi Siswa."
      );
    } catch (error: any) {
      console.error("ROLE UPDATE ERROR:", error);

      setErrorMessage(
        "Gagal mengubah role: " + getErrorMessage(error)
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // HAPUS PENGGUNA (permanen, pengaman berlapis)
  // =====================================================

  const handleOpenDelete = (user: UserProfile) => {
    if (user.role === "admin" || user.id === currentUserId) return;
    setDeleteUser(user);
    setDeleteConfirmText("");
    setErrorMessage("");
  };

  const deleteConfirmTarget = deleteUser?.email?.trim() || "HAPUS";
  const deleteConfirmMatches =
    deleteConfirmText.trim().toLowerCase() ===
    deleteConfirmTarget.toLowerCase();

  const handleDeleteUser = async () => {
    if (!deleteUser || deleting || !deleteConfirmMatches) return;
    if (deleteUser.role === "admin" || deleteUser.id === currentUserId) return;

    setDeleting(true);
    try {
      const { data, error } = await supabase.rpc("admin_delete_user", {
        p_user_id: deleteUser.id,
      });
      if (error) throw error;

      const result = data as {
        deleted?: boolean;
        message?: string;
      } | null;

      if (!result?.deleted) {
        toast.error(
          result?.message ||
            "Pengguna tidak terhapus. Muat ulang halaman lalu coba lagi."
        );
        return;
      }

      toast.success(
        result.message || "Pengguna berhasil dihapus permanen."
      );
      setDeleteUser(null);
      setDeleteConfirmText("");
      await fetchUsers();
    } catch (error: any) {
      const message = getErrorMessage(error);
      toast.error(
        /admin_delete_user|function|schema cache/i.test(message)
          ? "Fitur hapus pengguna belum tersedia di database. Coba lagi nanti."
          : `Gagal menghapus pengguna: ${message}`
      );
    } finally {
      setDeleting(false);
    }
  };

  // =====================================================
  // FORMAT DATA
  // =====================================================

  const formatDate = (date: string | null) => {
    if (!date) return "-";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return "-";

    return parsed.toLocaleDateString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const getPackageStatus = (user: UserProfile) => {
    if (user.role === "admin") return "admin";
    if (isPremiumActive(user)) return "premium";

    // Premium tanpa tanggal akhir = masa Premium dijeda:
    // 30 hari baru berjalan sejak login pertama siswa
    // (kohort tertahan verifikasi email). Bukan data rusak.
    if (user.is_premium && !user.premium_until) {
      return "premium-paused";
    }

    if (user.is_premium && user.premium_until) {
      return "expired";
    }

    return "free";
  };

  const formatAccountAge = (days: number | null | undefined) => {
    if (days === null || days === undefined) return null;
    if (days <= 0) return "Baru daftar hari ini";
    return `${days} hari sejak daftar`;
  };

  const getRemainingDays = (date: string | null) => {
    if (!date) return null;

    const difference =
      new Date(date).getTime() - Date.now();

    if (!Number.isFinite(difference)) return null;

    return Math.max(
      0,
      Math.ceil(difference / (1000 * 60 * 60 * 24))
    );
  };

  // =====================================================
  // TAMPILAN
  // =====================================================

  return (
    <div className="min-h-full space-y-6 p-4 md:space-y-8 md:p-6">
      {/* Header */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-emerald-300/30 bg-gradient-to-br from-[#0f3324] via-[#174b34] to-[#0b2e22] p-5 shadow-[0_30px_80px_-40px_rgba(6,78,59,0.7)] ring-1 ring-inset ring-white/10 md:p-7">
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
          className="pointer-events-none absolute -bottom-20 left-1/3 -z-10 h-48 w-48 rounded-full bg-emerald-400/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-emerald-200/60 to-transparent"
        />

        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400 text-[#123b29] shadow-md shadow-emerald-950/30">
                <Users className="h-5 w-5" />
              </div>
              <Badge
                variant="outline"
                className="border-emerald-200/20 bg-white/10 text-emerald-100"
              >
                ADMINISTRATION
              </Badge>
            </div>

            <h1 className="text-2xl font-extrabold tracking-[-0.035em] text-white md:text-3xl">
              Manajemen Pengguna
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
              Kelola akun, pantau status keanggotaan dan siswa yang
              belum pernah belajar, atur role, dan kelola akses
              Premium seluruh pengguna GradeUp.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 self-start md:self-center">
          <Button
            variant="outline"
            onClick={() => void handleExportCsv()}
            disabled={loading || saving || exporting}
            className="gap-2 rounded-xl border-emerald-300/40 bg-white/10 font-bold text-white transition-colors duration-300 hover:border-emerald-200/60 hover:bg-white/20 hover:text-white"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Ekspor CSV
          </Button>
          <Button
            variant="outline"
            onClick={() => void fetchUsers()}
            disabled={loading || saving}
            className="gap-2 rounded-xl border-emerald-300/40 bg-white/10 font-bold text-white transition-colors duration-300 hover:border-emerald-200/60 hover:bg-white/20 hover:text-white"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                loading ? "animate-spin" : ""
              }`}
            />
            Refresh Data
          </Button>
          </div>
        </div>
      </section>

      {/* Error utama */}
      {errorMessage && !isDialogOpen && (
        <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Terjadi Kesalahan
            </p>
            <p className="mt-1 break-words">{errorMessage}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchUsers()}
              className="mt-3 rounded-xl"
            >
              <RefreshCw className="mr-2 h-3.5 w-3.5" />
              Coba Lagi
            </Button>
          </div>
        </div>
      )}

      {/* Statistik */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <div className={statCard}>
          <CardAccent via="via-teal-400/70" />
          <div className="flex items-center justify-between">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 transition-transform duration-300 group-hover:scale-105 dark:bg-emerald-950 dark:text-emerald-300">
              <Users className="h-5 w-5" />
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          </div>
          <p className={`mt-4 text-sm ${mutedSoft}`}>
            Total Pengguna
          </p>
          <p
            className={`mt-1 text-2xl font-extrabold tabular-nums ${headingText}`}
          >
            {stats.total}
          </p>
          <p className={`mt-1 text-xs ${mutedSoft}`}>
            Seluruh akun terdaftar
          </p>
        </div>

        <div className={statCard}>
          <CardAccent via="via-amber-400/70" />
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 transition-transform duration-300 group-hover:scale-105 dark:text-amber-400">
            <Crown className="h-5 w-5" />
          </div>
          <p className={`mt-4 text-sm ${mutedSoft}`}>
            Premium Aktif
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
            {stats.premium}
          </p>
          <p className={`mt-1 text-xs ${mutedSoft}`}>
            Memiliki akses Premium
          </p>
        </div>

        <div className={statCard}>
          <CardAccent via="via-emerald-400/70" />
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 transition-transform duration-300 group-hover:scale-105 dark:text-emerald-400">
            <UserCheck className="h-5 w-5" />
          </div>
          <p className={`mt-4 text-sm ${mutedSoft}`}>
            Pengguna Gratis
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.free}
          </p>
          <p className={`mt-1 text-xs ${mutedSoft}`}>
            Bukan Premium aktif maupun dijeda
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNeverStartedOnly((value) => !value)}
          aria-pressed={neverStartedOnly}
          title="Siswa yang belum pernah membuka materi, mengerjakan ujian, maupun checkpoint pelajaran. Klik untuk memfilter daftar."
          className={`${statCard} text-left ${
            neverStartedOnly
              ? "border-amber-400 ring-2 ring-amber-400/40 dark:border-amber-500"
              : ""
          }`}
        >
          <CardAccent via="via-amber-400/70" />
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 transition-transform duration-300 group-hover:scale-105 dark:text-amber-400">
            <Clock3 className="h-5 w-5" />
          </div>
          <p className={`mt-4 text-sm ${mutedSoft}`}>
            Belum Pernah Belajar
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
            {stats.neverStarted}
          </p>
          <p className={`mt-1 text-xs ${mutedSoft}`}>
            &gt;7 hari: {stats.neverStartedOver7d} · &gt;30 hari:{" "}
            {stats.neverStartedOver30d}
            {neverStartedOnly ? " · filter aktif" : " · klik untuk filter"}
          </p>
        </button>

        <div className={`${statCard} col-span-2 lg:col-span-2 xl:col-span-1`}>
          <CardAccent via="via-violet-400/60" />
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 transition-transform duration-300 group-hover:scale-105 dark:text-violet-400">
            <Shield className="h-5 w-5" />
          </div>
          <p className={`mt-4 text-sm ${mutedSoft}`}>
            Administrator
          </p>
          <p
            className={`mt-1 text-2xl font-extrabold tabular-nums ${headingText}`}
          >
            {stats.admin}
          </p>
          <p className={`mt-1 text-xs ${mutedSoft}`}>
            Akun dengan hak admin
          </p>
        </div>
      </section>

      {/* Daftar pengguna */}
      <section className={cardGlass}>
        <CardAccent via="via-teal-400/70" />

        <div className="flex flex-col gap-4 border-b border-slate-200/70 p-4 dark:border-slate-800 md:flex-row md:items-center md:justify-between md:p-5">
          <div>
            <h2 className={`font-bold ${headingText}`}>
              Daftar Pengguna
            </h2>
            <p className={`mt-1 text-xs ${mutedSoft}`}>
              {neverStartedOnly && premiumFilter !== "all"
                ? `${totalCount} siswa belum pernah belajar dengan status ${activePremiumFilterLabel} sesuai pencarian`
                : neverStartedOnly
                  ? `${totalCount} siswa belum pernah belajar sesuai pencarian, diurutkan dari yang paling lama terdaftar`
                  : premiumFilter !== "all"
                    ? `${totalCount} pengguna dengan status ${activePremiumFilterLabel} sesuai pencarian`
                    : `${totalCount} pengguna sesuai pencarian dari ${stats.total} pengguna ditampilkan`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant={neverStartedOnly ? "outline" : "default"}
                size="sm"
                onClick={() => setNeverStartedOnly(false)}
                aria-pressed={!neverStartedOnly}
                className="rounded-full"
              >
                Semua Pengguna
              </Button>
              <Button
                type="button"
                variant={neverStartedOnly ? "default" : "outline"}
                size="sm"
                onClick={() => setNeverStartedOnly(true)}
                aria-pressed={neverStartedOnly}
                className="gap-1.5 rounded-full"
              >
                <Clock3 className="h-3.5 w-3.5" />
                Belum Pernah Belajar ({stats.neverStarted})
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={`text-xs font-semibold ${mutedSoft}`}>
                Status Premium:
              </span>
              {PREMIUM_FILTER_OPTIONS.map((option) => (
                <Button
                  key={option.value}
                  type="button"
                  variant={
                    premiumFilter === option.value
                      ? "default"
                      : "outline"
                  }
                  size="sm"
                  onClick={() => setPremiumFilter(option.value)}
                  aria-pressed={premiumFilter === option.value}
                  className="rounded-full"
                >
                  {option.label} ({premiumFilterCounts[option.value]})
                </Button>
              ))}
            </div>
            {premiumFilter !== "all" && (
              <p className={`mt-2 max-w-xl text-xs leading-relaxed ${mutedSoft}`}>
                Sisa masa dihitung dari tanggal berakhir Premium
                terhadap hari ini. Premium Dijeda belum berjalan
                (30 hari mulai login pertama), jadi tidak masuk
                rentang hari. Filter Premium aktif dan rentang sisa
                diurutkan dari yang paling cepat berakhir.
              </p>
            )}
            {neverStartedOnly && (
              <p className={`mt-2 max-w-xl text-xs leading-relaxed ${mutedSoft}`}>
                Belum pernah belajar berarti belum ada aktivitas membuka
                materi, pengerjaan ujian, maupun checkpoint pelajaran.
                Warna penanda: abu-abu sampai 7 hari, kuning 8–30 hari,
                merah lebih dari 30 hari sejak daftar.
              </p>
            )}
          </div>

          <div className="relative w-full md:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-600 dark:text-emerald-400" />
            <Input
              placeholder="Cari nama atau email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-10 rounded-xl border-slate-300 bg-white/80 pl-9 pr-9 focus-visible:ring-teal-500/30 dark:border-slate-700 dark:bg-slate-900/80"
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Hapus pencarian"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-emerald-50/80 hover:bg-emerald-50/80 dark:bg-slate-800/60 dark:hover:bg-slate-800/60">
                <TableHead className="min-w-[230px] pl-5">
                  Pengguna
                </TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status Paket</TableHead>
                <TableHead className="min-w-[175px]">
                  Masa Aktif Premium
                </TableHead>
                <TableHead className="min-w-[130px]">
                  Tanggal Daftar
                </TableHead>
                <TableHead className="min-w-[240px] pr-5 text-right">
                  Aksi
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center">
                    <div
                      className={`flex flex-col items-center justify-center gap-3 ${mutedSoft}`}
                    >
                      <Loader2 className="h-7 w-7 animate-spin text-teal-600 dark:text-emerald-400" />
                      <span className="text-sm">
                        Memuat data pengguna...
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-48 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 dark:bg-slate-800">
                        <UserRound className="h-6 w-6 text-teal-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <p className={`font-medium ${headingText}`}>
                          {search
                            ? "Pengguna tidak ditemukan"
                            : neverStartedOnly
                              ? "Tidak ada siswa yang belum pernah belajar"
                              : "Belum ada pengguna"}
                        </p>
                        <p className={`mt-1 text-sm ${mutedSoft}`}>
                          {search
                            ? "Coba gunakan kata kunci lain."
                            : neverStartedOnly
                              ? "Semua siswa sudah pernah belajar."
                              : "Data pengguna akan muncul di sini."}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                filteredUsers.map((user) => {
                  const status = getPackageStatus(user);
                  const remainingDays = getRemainingDays(
                    user.premium_until
                  );
                  const isCurrentUser = user.id === currentUserId;

                  return (
                    <TableRow
                      key={user.id}
                      className="transition-colors duration-300 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30"
                    >
                      <TableCell className="py-4 pl-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ring-1 ring-inset ${
                              user.role === "admin"
                                ? "bg-violet-500/10 text-violet-600 ring-violet-500/20 dark:text-violet-400"
                                : isPremiumActive(user)
                                  ? "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400"
                                  : "bg-emerald-500/10 text-teal-700 ring-emerald-500/20 dark:text-emerald-300"
                            }`}
                          >
                            {getInitials(
                              user.full_name,
                              user.email
                            )}
                          </div>

                          <div className="min-w-0">
                            <p
                              className={`truncate font-semibold ${headingText}`}
                            >
                              {user.full_name || "Tanpa Nama"}
                              {isCurrentUser && (
                                <span
                                  className={`ml-2 text-xs font-normal ${mutedSoft}`}
                                >
                                  (Anda)
                                </span>
                              )}
                            </p>
                            <p
                              className={`mt-0.5 flex items-center gap-1.5 truncate text-xs ${mutedSoft}`}
                            >
                              <Mail className="h-3 w-3 shrink-0" />
                              {user.email || "-"}
                            </p>
                            {user.never_started && (
                              <Badge
                                variant={
                                  (user.account_age_days ?? 0) > 30
                                    ? "danger"
                                    : (user.account_age_days ?? 0) > 7
                                      ? "warning"
                                      : "muted"
                                }
                                className="mt-1.5 gap-1"
                                title="Belum pernah membuka materi, mengerjakan ujian, maupun checkpoint pelajaran"
                              >
                                <Clock3 className="h-3 w-3" />
                                Belum pernah belajar
                                {user.account_age_days !== null &&
                                user.account_age_days !== undefined
                                  ? ` · ${user.account_age_days} hari`
                                  : ""}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        {user.role === "admin" ? (
                          <Badge className="gap-1 bg-violet-600 text-white hover:bg-violet-700">
                            <Shield className="h-3 w-3" />
                            Admin
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1">
                            <UserCheck className="h-3 w-3" />
                            Siswa
                          </Badge>
                        )}
                      </TableCell>

                      <TableCell>
                        {status === "admin" ? (
                          <Badge variant="muted" className="gap-1">
                            <Shield className="h-3 w-3" />
                            Akses Admin
                          </Badge>
                        ) : status === "premium" ? (
                          <Badge className="gap-1 border-0 bg-amber-500 text-white shadow-sm shadow-amber-500/30 hover:bg-amber-600">
                            <Crown className="h-3 w-3" />
                            Premium Aktif
                          </Badge>
                        ) : status === "expired" ? (
                          <Badge variant="danger">Kedaluwarsa</Badge>
                        ) : status === "premium-paused" ? (
                          <Badge variant="warning" className="gap-1">
                            <Clock3 className="h-3 w-3" />
                            Premium Dijeda
                          </Badge>
                        ) : (
                          <Badge variant="outline">Gratis</Badge>
                        )}
                      </TableCell>

                      <TableCell>
                        {user.role === "admin" ? (
                          <span className={`text-xs ${mutedSoft}`}>
                            Tidak dibatasi
                          </span>
                        ) : user.premium_until ? (
                          <div className="space-y-1">
                            <div
                              className={`flex items-center gap-1.5 text-xs font-medium ${headingText}`}
                            >
                              <Calendar
                                className={`h-3.5 w-3.5 ${mutedSoft}`}
                              />
                              {formatDate(user.premium_until)}
                            </div>

                            {isPremiumActive(user) &&
                              remainingDays !== null && (
                                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                  {remainingDays === 0
                                    ? "Berakhir hari ini"
                                    : `${remainingDays} hari tersisa`}
                                </p>
                              )}
                          </div>
                        ) : status === "premium-paused" ? (
                          <div className="space-y-1">
                            <div
                              className={`flex items-center gap-1.5 text-xs font-medium ${headingText}`}
                            >
                              <Clock3
                                className={`h-3.5 w-3.5 ${mutedSoft}`}
                              />
                              Dijeda
                            </div>
                            <p className="text-[11px] text-amber-600 dark:text-amber-400">
                              30 hari mulai login pertama
                            </p>
                          </div>
                        ) : (
                          <span className={`text-xs ${mutedSoft}`}>
                            Belum berlangganan
                          </span>
                        )}
                      </TableCell>

                      <TableCell className={`text-xs ${mutedSoft}`}>
                        <div>{formatDate(user.created_at)}</div>
                        {formatAccountAge(user.account_age_days) && (
                          <div className="mt-0.5">
                            {formatAccountAge(user.account_age_days)}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="pr-5">
                        <div className="flex min-w-[220px] flex-wrap justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDetailUserId(user.id)}
                            className={`gap-1.5 ${outlineBtn}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </Button>
                          {isCurrentUser ? (
                            <Badge variant="outline" className="text-xs">
                              Akun Anda
                            </Badge>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void handleUpdateRole(user)}
                              disabled={saving || loading}
                              className={`gap-1.5 ${outlineBtn}`}
                            >
                              <Shield className="h-3.5 w-3.5" />
                              {user.role === "admin"
                                ? "Jadikan Siswa"
                                : "Jadikan Admin"}
                            </Button>
                          )}

                          {user.role !== "admin" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenSetting(user)}
                              disabled={saving || loading}
                              className={`gap-1.5 ${outlineBtn}`}
                            >
                              <Sliders className="h-3.5 w-3.5" />
                              Atur Paket
                            </Button>
                          )}

                          {user.role === "admin" || isCurrentUser ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled
                              title={
                                isCurrentUser
                                  ? "Akun sendiri tidak bisa dihapus"
                                  : "Akun admin tidak bisa dihapus"
                              }
                              className="gap-1.5 rounded-xl border-slate-200 text-slate-400 dark:border-slate-800 dark:text-slate-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDelete(user)}
                              disabled={saving || loading || deleting}
                              title={`Hapus pengguna ${user.full_name || user.email || ""}`}
                              className="gap-1.5 rounded-xl border-red-200 text-red-600 transition-colors duration-300 hover:border-red-300 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:border-red-800 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {!loading && totalCount > 0 && (
          <div
            className={`flex flex-col gap-2 border-t border-slate-200/70 bg-emerald-50/40 px-5 py-3 text-xs dark:border-slate-800 dark:bg-slate-950/30 sm:flex-row sm:items-center sm:justify-between ${mutedSoft}`}
          >
            <span>
              Menampilkan {(currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, totalCount)} dari{" "}
              {totalCount} pengguna
            </span>
            <span className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 1 || loading}
                onClick={() =>
                  setCurrentPage((page) => Math.max(1, page - 1))
                }
              >
                Sebelumnya
              </Button>
              <span>
                Halaman {currentPage} dari {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages || loading}
                onClick={() =>
                  setCurrentPage((page) =>
                    Math.min(totalPages, page + 1)
                  )
                }
              >
                Berikutnya
              </Button>
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Data dari database GradeUp
            </span>
          </div>
        )}
      </section>

      {detailUserId !== null && (
        <Suspense fallback={null}>
          <StudentDetailDialog
            userId={detailUserId}
            open={detailUserId !== null}
            onOpenChange={(open) => {
              if (!open) setDetailUserId(null);
            }}
          />
        </Suspense>
      )}

      {/* Dialog Hapus Pengguna */}
      <Dialog
        open={deleteUser !== null}
        onOpenChange={(open) => {
          if (!deleting && !open) {
            setDeleteUser(null);
            setDeleteConfirmText("");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border-red-200/70 dark:border-red-900/50 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
                <Trash2 className="h-5 w-5" />
              </div>
              Hapus Pengguna Permanen
            </DialogTitle>
            <DialogDescription>
              Kamu akan menghapus{" "}
              <strong className="text-foreground">
                {deleteUser?.full_name || "Tanpa Nama"}
              </strong>
              {deleteUser?.email ? (
                <>
                  {" "}
                  (<strong className="text-foreground">{deleteUser.email}</strong>)
                </>
              ) : null}
              . Tindakan ini tidak bisa dibatalkan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {deleteUser && isPremiumActive(deleteUser) && (
              <div className="flex gap-2 rounded-2xl border border-amber-300/70 bg-amber-50 p-3 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  <strong>Premium pengguna ini masih aktif</strong> sampai{" "}
                  {formatDate(deleteUser.premium_until)}. Masa Premium itu
                  akan hilang permanen bila akun dihapus.
                </p>
              </div>
            )}
            <p>
              Data belajar, hasil ujian, badge, XP, tautan laporan orang
              tua, dan klaim promo 100 pertama (bila penerima — kuotanya
              kembali) akan ikut terhapus. Catatan transaksi pembayaran
              dipertahankan secara anonim untuk keuangan. Penghapusan ini
              tercatat di audit log.
            </p>
            <div>
              <label
                htmlFor="delete-user-confirm"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Ketik ulang {deleteUser?.email ? "email pengguna" : "kata HAPUS"}{" "}
                untuk mengonfirmasi:{" "}
                <span className="font-mono">{deleteConfirmTarget}</span>
              </label>
              <Input
                id="delete-user-confirm"
                value={deleteConfirmText}
                onChange={(event) => setDeleteConfirmText(event.target.value)}
                placeholder={deleteConfirmTarget}
                autoComplete="off"
                disabled={deleting}
                className="rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setDeleteUser(null);
                setDeleteConfirmText("");
              }}
              disabled={deleting}
              className={outlineBtn}
            >
              Batal
            </Button>
            <Button
              onClick={() => void handleDeleteUser()}
              disabled={deleting || !deleteConfirmMatches}
              className="gap-1.5 rounded-xl bg-red-600 font-bold text-white shadow-md shadow-red-600/20 transition-all duration-300 hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Hapus Permanen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Premium */}
      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!saving) {
            setIsDialogOpen(open);

            if (!open) {
              setErrorMessage("");
            }
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border-emerald-200/70 dark:border-emerald-900/50 sm:max-w-md">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent"
          />

          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Crown className="h-5 w-5" />
              </div>
              Atur Paket Premium
            </DialogTitle>

            <DialogDescription>
              Kelola masa aktif Premium untuk{" "}
              <strong className="text-foreground">
                {selectedUser?.full_name ||
                  selectedUser?.email ||
                  "pengguna"}
              </strong>.
            </DialogDescription>
          </DialogHeader>

          {/* Status saat ini */}
          <div className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/80 to-transparent p-4 dark:border-emerald-900/50 dark:from-emerald-950/40">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className={`text-xs ${mutedSoft}`}>
                  Status paket saat ini
                </p>

                <p className={`mt-1 font-semibold ${headingText}`}>
                  {selectedUser && isPremiumActive(selectedUser)
                    ? "Premium Aktif"
                    : selectedUser?.is_premium
                      ? selectedUser.premium_until
                        ? "Premium Kedaluwarsa"
                        : "Premium Dijeda"
                      : "Paket Gratis"}
                </p>
              </div>

              {selectedUser && isPremiumActive(selectedUser) ? (
                <Badge className="gap-1 bg-amber-500 text-white">
                  <Crown className="h-3 w-3" />
                  Aktif
                </Badge>
              ) : (
                <Badge variant="outline">
                  {selectedUser?.is_premium &&
                  !selectedUser.premium_until
                    ? "Dijeda"
                    : selectedUser?.is_premium
                      ? "Tidak Aktif"
                      : "Free"}
                </Badge>
              )}
            </div>

            {selectedUser?.premium_until ? (
              <div
                className={`mt-3 flex items-center gap-2 border-t border-emerald-200/60 pt-3 text-xs dark:border-emerald-900/50 ${mutedSoft}`}
              >
                <Clock3 className="h-3.5 w-3.5" />
                Berakhir: {formatDate(selectedUser.premium_until)}
              </div>
            ) : (
              selectedUser?.is_premium && (
                <div
                  className={`mt-3 flex items-center gap-2 border-t border-emerald-200/60 pt-3 text-xs dark:border-emerald-900/50 ${mutedSoft}`}
                >
                  <Clock3 className="h-3.5 w-3.5" />
                  Masa Premium 30 hari mulai berjalan saat login
                  pertama.
                </div>
              )
            )}
          </div>

          {/* Informasi Premium */}
          <div
            className={`flex items-start gap-2 rounded-2xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-relaxed ${mutedSoft}`}
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <span>
              Akses Premium memberikan pengguna hak akses ke kursus
              Premium sesuai ketentuan langganan GradeUp.
            </span>
          </div>

          {/* Durasi */}
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Pilih Satuan Waktu
              </label>

              <Select
                value={durationUnit}
                onValueChange={(value) =>
                  setDurationUnit(value as DurationUnit)
                }
                disabled={saving}
              >
                <SelectTrigger className="h-11 rounded-xl border-slate-300 focus:ring-teal-500/30 dark:border-slate-700">
                  <SelectValue placeholder="Pilih satuan..." />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="days">Hari</SelectItem>
                  <SelectItem value="months">Bulan</SelectItem>
                  <SelectItem value="years">Tahun</SelectItem>
                  <SelectItem value="custom">
                    Pilih Tanggal Spesifik
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {durationUnit !== "custom" ? (
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Jumlah Durasi (
                  {durationUnit === "days"
                    ? "Hari"
                    : durationUnit === "months"
                      ? "Bulan"
                      : "Tahun"}
                  )
                </label>

                <Input
                  type="number"
                  min={1}
                  step={1}
                  value={durationValue}
                  onChange={(event) =>
                    setDurationValue(
                      event.target.value === ""
                        ? 0
                        : Number(event.target.value)
                    )
                  }
                  disabled={saving}
                  className="h-11 rounded-xl border-slate-300 focus-visible:ring-teal-500/30 dark:border-slate-700"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Berlaku Sampai Tanggal
                </label>

                <Input
                  type="date"
                  value={customDate}
                  min={new Date().toLocaleDateString("en-CA", {
                    timeZone: "Asia/Jakarta",
                  })}
                  onChange={(event) =>
                    setCustomDate(event.target.value)
                  }
                  disabled={saving}
                  className="h-11 rounded-xl border-slate-300 focus-visible:ring-teal-500/30 dark:border-slate-700"
                />

                <p className={`text-xs ${mutedSoft}`}>
                  Akses berlaku sampai akhir tanggal yang dipilih.
                </p>
              </div>
            )}
          </div>

          {/* Error dialog */}
          {errorMessage && isDialogOpen && (
            <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{errorMessage}</span>
            </div>
          )}

          <DialogFooter className="flex-col gap-3 border-t border-slate-200/70 pt-4 dark:border-slate-800 sm:flex-row sm:justify-between">
            {selectedUser?.is_premium ? (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleRevokePremium}
                disabled={saving}
                className="w-full rounded-xl sm:w-auto"
              >
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <X className="mr-2 h-4 w-4" />
                )}
                Cabut Premium
              </Button>
            ) : (
              <div />
            )}

            <div className="flex w-full gap-2 sm:w-auto">
              <Button
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
                disabled={saving}
                className={`flex-1 sm:flex-none ${outlineBtn}`}
              >
                Batal
              </Button>

              <Button
                onClick={handleSavePremium}
                disabled={saving}
                className={`flex-1 gap-2 sm:flex-none ${primaryBtn}`}
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Crown className="h-4 w-4" />
                    Simpan Paket
                  </>
                )}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default AdminUsersPage;
