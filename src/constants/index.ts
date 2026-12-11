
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
  CalendarDays,
  TicketPercent,
  Share2,
  Gamepad2,
  ScrollText,
  GraduationCap,
  Calculator,
  Languages,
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
}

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
    // daftar Paket Ujian. Satu item menuju portal TKA yang
    // berdiri sendiri (/dashboard/tka) dengan ketiga jalurnya
    // (Materi, Latihan, Tryout), plus satu item per mata
    // pelajaran (Matematika, Bahasa Indonesia — cabang baru)
    // yang langsung membuka portal mapel itu. TIDAK ADA item
    // paket: portal hanya menampilkan Paket 1. SidebarShell
    // memakai daftar ini untuk sidebar desktop DAN drawer mobile.
    title: "PERSIAPAN TKA",
    items: [
      {
        label: "Persiapan TKA",
        to: "/dashboard/tka",
        icon: GraduationCap,
      },
      {
        label: "TKA Matematika",
        to: "/dashboard/tka/matematika",
        icon: Calculator,
      },
      {
        label: "TKA Bahasa Indonesia",
        to: "/dashboard/tka/bahasa-indonesia",
        icon: Languages,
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
      },
      {
        label: "Koleksi Saya",
        to: "/dashboard/collections",
        icon: Bookmark,
      },
      {
        label: "Pusat Belajar",
        to: "/dashboard/learning-schedule",
        icon: CalendarDays,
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
        icon: Trophy,
      },
      {
        label: "Papan Peringkat",
        to: "/dashboard/leaderboard",
        icon: Trophy,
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
