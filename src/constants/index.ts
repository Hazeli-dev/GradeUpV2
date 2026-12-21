import {
  LayoutDashboard,
  BookOpen,
  ClipboardList,
  Trophy,
  Award,
  BarChart3,
  History,
  Settings,
  CircleHelp,
  Crown,
  Users,
  FolderTree,
  Library,
  Receipt,
  FileBarChart,
  SlidersHorizontal,
  Bookmark,
  Megaphone,
  MessageCircle,
  Compass,
  Medal,
  TicketPercent,
  Share2,
  Gamepad2,
  ScrollText,
  GraduationCap,
  type LucideIcon,
} from "lucide-react";

// ==========================================
// INFORMASI APLIKASI
// ==========================================

export const APP_NAME = "GradeUp";

export const CONTACT = {
  email: "zaqicemerlang@gmail.com",
  phone: "+6281233773620",
  address: "Jl. Prambon - Tanjunganom. Jogomerto Tanjunganom Nganjuk Jawa Timur",
};

// ==========================================
// TIPE NAVIGASI
// ==========================================

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
  /** Penanda stabil untuk sorotan tur panduan (atribut data-tour). */
  tourId?: string;
}

/** Event membuka tur panduan siswa (dari menu Panduan). */
export const OPEN_WELCOME_TOUR_EVENT = "gradeup:open-welcome-tour";
/**
 * Penanda sessionStorage pemutaran ulang tur dari menu Panduan.
 * Ditulis SEBELUM navigasi ke Overview dan dibaca komponen tur saat
 * tiba di Overview, jadi permintaan tidak hilang di tengah navigasi
 * (event sesaat saja terbukti bisa hilang/kalah balapan dengan
 * perubahan state profil). Nilainya timestamp permintaan.
 */
export const WELCOME_TOUR_REPLAY_KEY = "gradeup-welcome-tour-replay";
/** Event tur meminta drawer menu HP dibuka/ditutup (SidebarShell). */
export const TOUR_OPEN_MOBILE_MENU_EVENT = "gradeup:tour-open-mobile-menu";
export const TOUR_CLOSE_MOBILE_MENU_EVENT = "gradeup:tour-close-mobile-menu";
/** Event onboarding jenjang/kelas selesai disimpan atau ditunda. */
export const EDUCATION_ONBOARDING_DONE_EVENT =
  "gradeup:education-onboarding-done";

export interface NavGroup {
  title: string;
  items: NavItem[];
}

// ==========================================
// NAVIGASI HALAMAN PUBLIK
// ==========================================

export const PUBLIC_NAV: { label: string; to: string }[] = [
  { label: "Beranda", to: "/" },
  { label: "Fitur", to: "/features" },
  { label: "Materi", to: "/courses" },
  { label: "Ujian", to: "/exams" },
  { label: "Harga", to: "/pricing" },
  { label: "Buku", to: "/buku" },
  { label: "FAQ", to: "/faq" },
];

// ==========================================
// NAVIGASI DASHBOARD SISWA
// ==========================================

export const STUDENT_NAV: NavGroup[] = [
  {
    title: "MENU UTAMA",
    items: [
      {
        label: "Overview",
        to: "/dashboard",
        icon: LayoutDashboard,
        end: true,
      },
    ],
  },
  {
    // Menu TKA berdiri sendiri (penegasan user 2026-12-11): jalur
    // Persiapan TKA punya navigasi tersendiri, bukan filter di
    // daftar ujian biasa. CUKUP SATU item "Persiapan TKA" menuju
    // portal (/dashboard/tka) — pemilihan jenjang (SD/SMP/SMA)
    // dan mata pelajaran hanya di dalam portal, tidak ada item
    // menu per jenjang/mata pelajaran
    // (perintah user 2026-12-11). SidebarShell memakai daftar
    // ini untuk sidebar desktop DAN drawer mobile, jadi satu
    // item ini berlaku untuk keduanya.
    title: "PERSIAPAN TKA",
    items: [
      {
        label: "Persiapan TKA",
        to: "/dashboard/tka",
        icon: GraduationCap,
        tourId: "persiapan-tka",
      },
    ],
  },
  {
    title: "PEMBELAJARAN",
    items: [
      {
        label: "Materi Belajar",
        to: "/dashboard/courses",
        icon: BookOpen,
        tourId: "materi-belajar",
      },
      {
        label: "Koleksi Saya",
        to: "/dashboard/collections",
        icon: Bookmark,
      },
      {
        label: "Pusat Belajar",
        to: "/dashboard/learning-schedule",
        icon: Compass,
        tourId: "pusat-belajar",
      },
    ],
  },
  {
    title: "EVALUASI & UJIAN",
    items: [
      {
        label: "Paket Ujian",
        to: "/dashboard/exams",
        icon: ClipboardList,
        tourId: "paket-ujian",
      },
      {
        label: "Hasil Belajar",
        to: "/dashboard/results",
        icon: Award,
      },
      {
        label: "Statistik Belajar",
        to: "/dashboard/statistics",
        icon: BarChart3,
      },
    ],
  },
  {
    title: "PENGEMBANGAN DIRI",
    items: [
      {
        label: "GradeUp Games",
        to: "/dashboard/games",
        icon: Gamepad2,
      },
      {
        label: "Pencapaian",
        to: "/dashboard/achievements",
        icon: Medal,
        tourId: "pencapaian",
      },
      {
        label: "Papan Peringkat",
        to: "/dashboard/leaderboard",
        icon: Trophy,
        tourId: "papan-peringkat",
      },
      {
        label: "Sertifikatku",
        to: "/dashboard/certificates",
        icon: ScrollText,
      },
      {
        label: "Riwayat Aktivitas",
        to: "/dashboard/activity",
        icon: History,
      },
    ],
  },
  {
    title: "PENGATURAN",
    items: [
      {
        label: "Pengaturan",
        to: "/dashboard/settings",
        icon: Settings,
      },
      {
        label: "Panduan",
        to: "/dashboard/panduan",
        icon: CircleHelp,
      },
    ],
  },
  {
    // Buku digital adalah produk berbayar, bukan fasilitas materi,
    // jadi menunya di bawah dengan label Promo Buku (user 2026-12-21).
    // Katalog yang sama dengan halaman publik /buku, agar siswa
    // login/PWA tetap bisa melihat koleksi dan promo bonus Premium
    // pembeli buku berbayar (tanpa kode, tanpa total buku).
    title: "PROMO",
    items: [
      {
        label: "Promo Buku",
        to: "/buku",
        icon: Library,
      },
    ],
  },
];

// ==========================================
// NAVIGASI DASHBOARD ADMIN
// ==========================================

export const ADMIN_NAV: NavGroup[] = [
  {
    title: "MENU UTAMA",
    items: [
      {
        label: "Overview",
        to: "/admin",
        icon: LayoutDashboard,
        end: true,
      },
    ],
  },
  {
    title: "MANAJEMEN AKADEMIK",
    items: [
      {
        label: "Manajemen Materi",
        to: "/admin/courses",
        icon: BookOpen,
      },
      {
        label: "Kategori Materi",
        to: "/admin/categories",
        icon: FolderTree,
      },
      {
        label: "Paket Ujian",
        to: "/admin/exams",
        icon: ClipboardList,
      },
      {
        label: "Bank Soal",
        to: "/admin/questions",
        icon: Library,
      },
    ],
  },
  {
    title: "PENGGUNA & KOMUNIKASI",
    items: [
      {
        label: "Manajemen Pengguna",
        to: "/admin/users",
        icon: Users,
      },
      {
        label: "Chat Siswa",
        to: "/admin/chats",
        icon: MessageCircle,
      },
      {
        label: "Manajemen Pengumuman",
        to: "/admin/announcements",
        icon: Megaphone,
      },
    ],
  },
  {
    title: "MONETISASI",
    items: [
      {
        label: "Transaksi",
        to: "/admin/transactions",
        icon: Receipt,
      },
      {
        label: "Manajemen Paket Premium",
        to: "/admin/premium-plans",
        icon: Crown,
      },
      {
        label: "Manajemen Promo",
        to: "/admin/promos",
        icon: TicketPercent,
      },
      {
        label: "Referral",
        to: "/admin/referrals",
        icon: Share2,
      },
    ],
  },
  {
    title: "ANALITIK & SISTEM",
    items: [
      {
        label: "Laporan & Analitik",
        to: "/admin/reports",
        icon: FileBarChart,
      },
      {
        label: "Gamifikasi",
        to: "/admin/gamification",
        icon: Trophy,
      },
      {
        label: "Pengaturan Sistem",
        to: "/admin/settings",
        icon: SlidersHorizontal,
      },
    ],
  },
];

// ==========================================
// NAVIGASI UPGRADE PREMIUM
// ==========================================

export const UPGRADE_NAV = {
  label: "Upgrade Premium",
  icon: Crown,
  tourId: "upgrade-premium",
};

// ==========================================
// KONSTANTA PEMBELAJARAN
// ==========================================

export const LEVELS = ["SD", "SMP", "SMA", "Umum"] as const;

export const DIFFICULTIES = ["Mudah", "Sedang", "Sulit"] as const;

// ==========================================
// WARNA GRAFIK GRADEUP
// ==========================================

export const CHART_COLORS = {
  primary: "#0F766E",
  secondary: "#10B981",
  accent: "#34D399",
  soft: "#99F6E4",
  muted: "#94A3B8",
  danger: "#F87171",
};
