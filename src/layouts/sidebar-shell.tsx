import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  CheckCheck,
  ChevronsLeft,
  ChevronsRight,
  Gift,
  Megaphone,
  Menu,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { GlobalSearch } from "@/components/shared/global-search";
import { RouteBreadcrumb } from "@/components/shared/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  TOUR_CLOSE_MOBILE_MENU_EVENT,
  TOUR_OPEN_MOBILE_MENU_EVENT,
  type NavItem,
  type NavGroup,
} from "@/constants";

// Mendukung navigasi biasa dan navigasi berbasis kategori.
type SidebarNav = NavItem[] | NavGroup[];

interface SidebarShellProps {
  /**
   * Status Premium dari satu-satunya useStudentMembership di
   * StudentLayout. Admin tidak mengopernya (null): menu Upgrade
   * Premium memang tidak ada di navigasi admin.
   */
  isPremium?: boolean | null;
  nav: SidebarNav;
  compactMenu?: boolean;
  areaLabel?: string;
  storageKey: string;
  topbarRight: ReactNode;
  /** Tampilkan pencarian global materi+ujian di topbar (area siswa). */
  showGlobalSearch?: boolean;
  /** Lonceng pengumuman untuk siswa; admin tidak menerimanya. */
  showAnnouncements?: boolean;
  /**
   * Cadangkan ruang bawah konten untuk tumpukan FAB siswa
   * (promo melayang di atas tombol chat) agar isi terakhir —
   * termasuk kartu/bar progres — bisa digulir sampai bebas
   * dari FAB, bukan tertutup permanen di akhir halaman.
   */
  reserveFabSpace?: boolean;
  /** Tujuan klik logo (admin: /admin, bukan beranda publik). */
  logoTo?: string;
  /** Konten opsional di atas topbar, ikut menempel saat scroll (mis. banner pemeliharaan siswa). */
  topBanner?: ReactNode;
  sidebarFooter?: ReactNode;
  actionItem?: {
    label: string;
    icon: NavItem["icon"];
    onClick: () => void;
    tourId?: string;
  };
}

type Announcement = {
  id: string;
  title: string;
  content: string;
  category: string;
  published_at: string | null;
  expires_at: string | null;
  created_at: string;
};

/**
 * Notifikasi pribadi: hanya untuk siswa yang sedang login
 * (misalnya referral diterima atau hadiah Premium). RLS di
 * server memastikan siswa lain tidak bisa membacanya. Baris
 * yang sudah dibaca hilang otomatis 1 hari sesudah dibaca.
 */
type PersonalNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  link_path: string | null;
  read_at: string | null;
  created_at: string;
};

const BULAN_ID: Record<string, number> = {
  januari: 0,
  februari: 1,
  maret: 2,
  april: 3,
  mei: 4,
  juni: 5,
  juli: 6,
  agustus: 7,
  september: 8,
  oktober: 9,
  november: 10,
  desember: 11,
};

/**
 * Notifikasi "Premium mau habis" kedaluwarsa tampil sesudah
 * tanggal berakhir di badannya ("Premium kamu aktif sampai
 * 28 Desember 2026. ...") lewat — pengingat yang tanggalnya
 * sudah lampau tidak boleh tampil basi, apalagi belum dibaca.
 * Cadangan: yang berumur lebih dari 8 hari (pengingat paling
 * awal H-7) juga dianggap basi. Notifikasi lain tidak disentuh.
 */
function notifikasiPremiumBasi(item: PersonalNotification): boolean {
  if (item.kind !== "premium_mau_habis") return false;

  const cocok = item.body.match(
    /aktif sampai\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i
  );
  if (cocok) {
    const bulan = BULAN_ID[cocok[2].toLowerCase()];
    if (bulan !== undefined) {
      // Akhir hari tanggal berakhir (WIB): basi mulai hari sesudahnya.
      const akhirHariWib =
        Date.UTC(Number(cocok[3]), bulan, Number(cocok[1]), 17, 0, 0);
      return Date.now() > akhirHariWib;
    }
  }

  const dibuat = new Date(item.created_at).getTime();
  return (
    Number.isFinite(dibuat) &&
    Date.now() - dibuat > 8 * 24 * 60 * 60_000
  );
}

/* ------------------------------------------------------------------ */
/* Dekorasi visual (murni tampilan, statis, tidak interaktif)          */
/* ------------------------------------------------------------------ */

/**
 * Latar dekoratif untuk sidebar (desktop dan drawer mobile).
 * Selalu dirender di dalam wrapper "dark", sehingga memakai nada gelap
 * di light mode maupun dark mode.
 */
function SidebarDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {/* Pencahayaan lembut dari sudut kiri atas */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(110,231,183,0.16),transparent_55%)]" />
      <div className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/30 blur-3xl dark:bg-emerald-500/20" />
      <div className="absolute -bottom-20 -right-20 h-64 w-64 rounded-full bg-teal-300/35 blur-3xl dark:bg-teal-500/20" />
      <div className="absolute inset-x-0 bottom-0 h-2/5 bg-[radial-gradient(rgba(5,150,105,0.28)_1px,transparent_1.5px)] [background-size:22px_22px] [mask-image:linear-gradient(to_top,#000,transparent)] dark:bg-[radial-gradient(rgba(110,231,183,0.18)_1px,transparent_1.5px)]" />
      <div className="absolute -right-10 top-1/3 h-32 w-32 rotate-12 rounded-[2rem] border border-emerald-400/30 dark:border-emerald-400/15" />
    </div>
  );
}

/** Ambient glow lembut di area konten dashboard. */
function ContentDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute -right-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-emerald-300/40 blur-[110px] dark:bg-emerald-500/15" />
      <div className="absolute left-[6%] top-32 h-72 w-72 rounded-full bg-emerald-200/50 blur-[100px] dark:bg-emerald-500/[0.07]" />
      <div className="absolute -bottom-40 left-1/3 h-[26rem] w-[26rem] rounded-full bg-teal-300/30 blur-[110px] dark:bg-teal-600/15" />
    </div>
  );
}

/** Cangkang dashboard dengan sidebar responsif dan navigasi kategori. */
export function SidebarShell({
  isPremium = null,
  nav,
  compactMenu = false,
  areaLabel,
  storageKey,
  topbarRight,
  showGlobalSearch = false,
  showAnnouncements = true,
  reserveFabSpace = false,
  logoTo = "/",
  topBanner,
  sidebarFooter,
  actionItem,
}: SidebarShellProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [personalNotifications, setPersonalNotifications] = useState<
    PersonalNotification[]
  >([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] =
    useState<Announcement | null>(null);
  const [selectedPersonal, setSelectedPersonal] =
    useState<PersonalNotification | null>(null);

  const location = useLocation();

  useEffect(() => {
    setMobileSearchOpen(false);
  }, [location.pathname]);

  // ==========================================
  // NORMALISASI NAVIGASI
  // ==========================================

  const groupedNav = useMemo<NavGroup[]>(() => {
    if (nav.length === 0) return [];

    const firstItem = nav[0];

    if ("items" in firstItem) {
      return nav as NavGroup[];
    }

    return [
      {
        title: "",
        items: nav as NavItem[],
      },
    ];
  }, [nav]);

  // Menyembunyikan menu Upgrade Premium jika akun sudah Premium.
  const visibleNav = useMemo<NavGroup[]>(() => {
    return groupedNav
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          const isUpgradeMenu = /upgrade\s*premium/i.test(item.label);
          return !isUpgradeMenu || isPremium === false;
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [groupedNav, isPremium]);

  const visibleActionItem =
    actionItem &&
    (!/upgrade\s*premium/i.test(actionItem.label) || isPremium === false)
      ? actionItem
      : undefined;

  const allVisibleItems = useMemo(
    () => visibleNav.flatMap((group) => group.items),
    [visibleNav]
  );

  const current = allVisibleItems.find((item) =>
    item.end
      ? location.pathname === item.to
      : location.pathname.startsWith(item.to)
  );

  const unreadAnnouncementCount = useMemo(
    () => announcements.filter((item) => !readIds.includes(item.id)).length,
    [announcements, readIds]
  );
  const unreadPersonalCount = useMemo(
    () => personalNotifications.filter((item) => !item.read_at).length,
    [personalNotifications]
  );
  const unreadCount = unreadAnnouncementCount + unreadPersonalCount;

  // ==========================================
  // EFEK SIDEBAR
  // ==========================================

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Tur panduan siswa membuka drawer HP agar menu yang disorot
  // terlihat, lalu menutupnya lagi saat tur selesai/dilewati.
  useEffect(() => {
    const openMenu = () => setMobileOpen(true);
    const closeMenu = () => setMobileOpen(false);
    window.addEventListener(TOUR_OPEN_MOBILE_MENU_EVENT, openMenu);
    window.addEventListener(TOUR_CLOSE_MOBILE_MENU_EVENT, closeMenu);
    return () => {
      window.removeEventListener(TOUR_OPEN_MOBILE_MENU_EVENT, openMenu);
      window.removeEventListener(TOUR_CLOSE_MOBILE_MENU_EVENT, closeMenu);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, collapsed ? "1" : "0");
    } catch {
      // Abaikan jika penyimpanan browser tidak tersedia.
    }
  }, [collapsed, storageKey]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  // ==========================================
  // NOTIFIKASI PENGUMUMAN
  // ==========================================

  const loadAnnouncements = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoadingAnnouncements(true);
    }

    try {
      // getSession membaca cache lokal (tanpa request jaringan).
      // Keamanan tetap di RLS: query di bawah berjalan dengan JWT
      // sesi ini dan hanya bisa membaca data yang diizinkan.
      const {
        data: { session },
        error: authError,
      } = await supabase.auth.getSession();

      if (authError) throw authError;

      const user = session?.user;

      if (!user) {
        setAnnouncements((previous) =>
          previous.length === 0 ? previous : []
        );
        setPersonalNotifications((previous) =>
          previous.length === 0 ? previous : []
        );
        setReadIds((previous) =>
          previous.length === 0 ? previous : []
        );
        return;
      }

      // Hanya pengumuman yang jendela tampilnya sedang berjalan:
      // published_at null/sudah lewat dan expires_at null/belum
      // lewat. RLS di server menegakkan aturan yang sama.
      const nowIso = new Date().toISOString();
      const announcementResult = await supabase
        .from("announcements")
        .select(
          "id, title, content, category, published_at, expires_at, created_at"
        )
        .eq("status", "Published")
        .or(`published_at.is.null,published_at.lte.${nowIso}`)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
        .order("published_at", {
          ascending: false,
          nullsFirst: false,
        })
        .limit(20);

      if (announcementResult.error) throw announcementResult.error;

      const nextAnnouncements = (announcementResult.data ??
        []) as Announcement[];

      // Status baca hanya untuk 20 pengumuman yang ditampilkan,
      // bukan seluruh riwayat baca siswa.
      let nextReadIds: string[] = [];

      if (nextAnnouncements.length > 0) {
        const readResult = await supabase
          .from("announcement_reads")
          .select("announcement_id")
          .eq("user_id", user.id)
          .in(
            "announcement_id",
            nextAnnouncements.map((item) => item.id)
          );

        if (readResult.error) throw readResult.error;

        nextReadIds = (readResult.data ?? []).map(
          (item) => item.announcement_id
        );
      }

      // Bandingkan dulu: polling yang tidak menemukan perubahan
      // tidak boleh me-render ulang seluruh sidebar.
      setAnnouncements((previous) =>
        previous.length === nextAnnouncements.length &&
        previous.every((item, index) => {
          const next = nextAnnouncements[index];
          return (
            item.id === next.id &&
            item.title === next.title &&
            item.content === next.content &&
            item.category === next.category &&
            item.published_at === next.published_at &&
            item.expires_at === next.expires_at &&
            item.created_at === next.created_at
          );
        })
          ? previous
          : nextAnnouncements
      );

      setReadIds((previous) =>
        previous.length === nextReadIds.length &&
        previous.every((id) => nextReadIds.includes(id))
          ? previous
          : nextReadIds
      );

      // Notifikasi pribadi milik siswa ini saja. Yang sudah
      // dibaca lebih dari 1 hari tidak ditampilkan lagi, sejalan
      // dengan pembersihan harian di server. Kegagalan memuat
      // bagian ini tidak boleh menggagalkan pengumuman umum.
      try {
        const readCutoffIso = new Date(
          Date.now() - 24 * 60 * 60_000
        ).toISOString();
        // Pengingat Premium mau habis yang tua tidak ikut dimuat
        // (pengingat paling awal H-7) agar tidak memenuhi daftar
        // dan lencana belum dibaca dengan kabar basi.
        const premiumReminderCutoffIso = new Date(
          Date.now() - 8 * 24 * 60 * 60_000
        ).toISOString();
        const personalResult = await supabase
          .from("personal_notifications")
          .select("id, kind, title, body, link_path, read_at, created_at")
          .eq("user_id", user.id)
          .or(`read_at.is.null,read_at.gt.${readCutoffIso}`)
          .or(
            `kind.neq.premium_mau_habis,created_at.gt.${premiumReminderCutoffIso}`
          )
          .order("created_at", { ascending: false })
          .limit(20);

        if (personalResult.error) throw personalResult.error;

        const nextPersonal = (
          (personalResult.data ?? []) as PersonalNotification[]
        ).filter((item) => !notifikasiPremiumBasi(item));

        setPersonalNotifications((previous) =>
          previous.length === nextPersonal.length &&
          previous.every((item, index) => {
            const next = nextPersonal[index];
            return (
              item.id === next.id &&
              item.title === next.title &&
              item.body === next.body &&
              item.read_at === next.read_at &&
              item.created_at === next.created_at
            );
          })
            ? previous
            : nextPersonal
        );
      } catch (personalError) {
        console.error(
          "Gagal memuat notifikasi pribadi:",
          personalError
        );
      }
    } catch (error) {
      console.error("Gagal memuat pengumuman:", error);

      if (showLoading) {
        toast.error("Gagal memuat notifikasi pengumuman.");
      }
    } finally {
      if (showLoading) {
        setLoadingAnnouncements(false);
      }
    }
  }, []);

  useEffect(() => {
    if (showAnnouncements) void loadAnnouncements();
  }, [loadAnnouncements, showAnnouncements]);

  // Pemeriksaan pengumuman otomatis setiap 3 menit. Pengumuman
  // tidak butuh ketepatan detik; interval lama (30 detik) membuang
  // request dan baterai di semua halaman siswa.
  useEffect(() => {
    if (!showAnnouncements) return;
    const notificationInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadAnnouncements(false);
      }
    }, 3 * 60_000);

    return () => {
      window.clearInterval(notificationInterval);
    };
  }, [loadAnnouncements, showAnnouncements]);

  const markAsRead = async (announcementId: string) => {
    if (readIds.includes(announcementId)) return;

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) return;

      const { error } = await supabase
        .from("announcement_reads")
        .upsert(
          {
            announcement_id: announcementId,
            user_id: user.id,
          },
          {
            onConflict: "announcement_id,user_id",
            ignoreDuplicates: true,
          }
        );

      if (error) throw error;

      setReadIds((previous) =>
        previous.includes(announcementId)
          ? previous
          : [...previous, announcementId]
      );
    } catch (error) {
      console.error("Gagal memperbarui status baca:", error);
      toast.error("Gagal menyimpan status pengumuman.");
    }
  };

  const openAnnouncement = (announcement: Announcement) => {
    setSelectedAnnouncement(announcement);
    void markAsRead(announcement.id);
  };

  const markPersonalAsRead = async (
    notification: PersonalNotification
  ) => {
    // Waktu baca pertama yang berlaku: membuka lagi tidak
    // menggeser jadwal hilang 1 hari sesudah dibaca.
    if (notification.read_at) return;

    const readAt = new Date().toISOString();
    setPersonalNotifications((previous) =>
      previous.map((item) =>
        item.id === notification.id ? { ...item, read_at: readAt } : item
      )
    );
    setSelectedPersonal((previous) =>
      previous && previous.id === notification.id
        ? { ...previous, read_at: readAt }
        : previous
    );

    const { error } = await supabase
      .from("personal_notifications")
      .update({ read_at: readAt })
      .eq("id", notification.id)
      .is("read_at", null);

    if (error) {
      console.error("Gagal menyimpan status baca pribadi:", error);
      toast.error("Status notifikasi gagal diperbarui.");
      void loadAnnouncements(false);
    }
  };

  const openPersonal = (notification: PersonalNotification) => {
    setSelectedPersonal(notification);
    void markPersonalAsRead(notification);
  };

  const formatDate = (date: string | null) => {
    if (!date) return "-";

    return new Date(date).toLocaleString("id-ID", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    });
  };

  // ==========================================
  // KOMPONEN MENU SIDEBAR
  // ==========================================
  // Menu ini selalu dirender di dalam wrapper "dark",
  // sehingga varian dark: aktif di light mode maupun dark mode.

  const links = (isCollapsed: boolean) => (
    <nav
      className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      aria-label="Navigasi utama"
    >
      {visibleNav.map((group, groupIndex) => (
        <div
          key={group.title || `group-${groupIndex}`}
          className={cn(
            compactMenu ? "space-y-0.5" : "space-y-1"
          )}
        >
          {/* Judul kategori */}
          {!isCollapsed && group.title && (
            <div
              className={cn(
                "px-3 pb-2 pt-2 first:pt-0",
                compactMenu && "pb-1.5 pt-1.5"
              )}
            >
              <p
                className={cn(
                  "flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.13em] text-teal-800/70 dark:text-emerald-200/80",
                  compactMenu && "text-[9px] tracking-[0.12em]"
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-1 w-1 shrink-0 rounded-full bg-emerald-400"
                />
                {group.title}
              </p>
            </div>
          )}

          {/* Item navigasi */}
          {group.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              data-tour={item.tourId}
              title={isCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-200 motion-reduce:transition-none",
                  compactMenu && "gap-2.5 px-3 py-2 text-xs",
                  isCollapsed && "justify-center px-0",
                  isActive
                    ? "bg-gradient-to-r from-teal-700 to-emerald-600 text-white shadow-md shadow-black/20 ring-1 ring-inset ring-white/20 dark:from-emerald-600 dark:to-teal-600"
                    : "text-slate-600 hover:bg-emerald-100/70 hover:text-teal-800 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-white/90" />
                  )}

                  <item.icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0 transition-transform duration-200 motion-reduce:transition-none",
                      compactMenu && "h-[17px] w-[17px]",
                      !isActive && "group-hover:scale-110"
                    )}
                  />

                  {!isCollapsed && (
                    <span className="truncate">{item.label}</span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>
      ))}

      {/* Tombol Upgrade Premium */}
      {visibleActionItem && (
        <div className="pt-2">
          {!isCollapsed && (
            <div className="mb-3 h-px bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />
          )}

          <button
            type="button"
            data-tour={visibleActionItem.tourId}
            onClick={visibleActionItem.onClick}
            title={isCollapsed ? visibleActionItem.label : undefined}
            className={cn(
              "group relative flex w-full items-center gap-3 overflow-hidden rounded-xl bg-gradient-to-br from-teal-700 via-teal-700 to-emerald-500 px-3 py-2.5 text-sm font-bold text-white shadow-lg shadow-black/25 ring-1 ring-inset ring-white/20 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:from-emerald-500 dark:via-emerald-500 dark:to-teal-400 dark:text-slate-950 dark:ring-white/30",
              compactMenu && "gap-2.5 py-2 text-xs",
              isCollapsed && "justify-center px-0"
            )}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-white/20 blur-xl"
            />

            <visibleActionItem.icon
              className={cn(
                "relative h-[18px] w-[18px] shrink-0 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none",
                compactMenu && "h-[17px] w-[17px]"
              )}
            />

            {!isCollapsed && (
              <span className="relative truncate">
                {visibleActionItem.label}
              </span>
            )}
          </button>
        </div>
      )}
    </nav>
  );

  return (
    <div className="relative isolate min-h-screen bg-background">
      <ContentDecor />

      {/* ========================================
          SIDEBAR DESKTOP
          Deep forest green yang lebih hidup, tetap lebih gelap
          dari isi halaman, baik di light mode maupun dark mode.
      ======================================== */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 isolate hidden h-dvh max-h-dvh flex-col overflow-hidden border-r border-emerald-300/15 bg-brand-deep shadow-[4px_0_24px_-12px_rgba(6,40,28,0.4)] transition-[width] duration-300 motion-reduce:transition-none dark:border-emerald-400/10 dark:bg-brand-deep-dark lg:flex",
          collapsed ? "w-[76px]" : "w-56"
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-0 z-10 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent"
        />

        {/* Wrapper "dark": seluruh isi sidebar memakai tema gelap */}
        <div className="dark relative flex h-full w-full flex-col">
          <SidebarDecor />

          {/* Logo */}
          <div
            className={cn(
              "relative flex h-16 shrink-0 items-center border-b border-white/10 bg-white/[0.04] px-4 backdrop-blur-sm",
              collapsed && "justify-center px-0"
            )}
          >
            <Logo compact={collapsed} to={logoTo} variant="dark" />

            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent"
            />
          </div>

          {/* Label dashboard */}
          {areaLabel && !collapsed && (
            <div className="px-5 pt-4">
              <Badge
                variant="default"
                className="gap-1.5 border border-teal-200/80 bg-teal-50 text-teal-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200"
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                />
                {areaLabel}
              </Badge>
            </div>
          )}

          {/* Navigasi */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden pt-2">
            {links(collapsed)}
          </div>

          {/* Footer sidebar */}
          {sidebarFooter && !collapsed && (
            <div className="p-3">{sidebarFooter}</div>
          )}

          {/* Tombol collapse */}
          <div className="shrink-0 border-t border-emerald-200/60 bg-white/40 p-3 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.04]">
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "w-full text-slate-600 hover:bg-emerald-100/70 hover:text-teal-800 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white",
                collapsed ? "px-0" : "justify-start"
              )}
              onClick={() => setCollapsed((value) => !value)}
              aria-label={
                collapsed ? "Perluas sidebar" : "Ciutkan sidebar"
              }
            >
              {collapsed ? (
                <ChevronsRight />
              ) : (
                <>
                  <ChevronsLeft />
                  Sembunyikan
                </>
              )}
            </Button>
          </div>
        </div>
      </aside>

      {/* ========================================
          DRAWER MOBILE
      ======================================== */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[60] lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />

          <aside className="absolute inset-y-0 left-0 isolate flex h-dvh max-h-dvh w-72 max-w-[85vw] animate-fade-up flex-col overflow-hidden bg-brand-deep shadow-2xl dark:bg-brand-deep-dark">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 z-10 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent"
            />

            <div className="dark relative flex h-full w-full flex-col">
              <SidebarDecor />

              <div className="relative flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-white/[0.04] px-4 backdrop-blur-sm">
                <Logo to={logoTo} variant="dark" />

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Tutup menu"
                >
                  <X />
                </Button>
              </div>

              {areaLabel && (
                <div className="px-5 pt-4">
                  <Badge
                    variant="default"
                    className="gap-1.5 border border-teal-200/80 bg-teal-50 text-teal-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200"
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                    />
                    {areaLabel}
                  </Badge>
                </div>
              )}

              <div className="flex min-h-0 flex-1 flex-col overflow-hidden pt-2">
                {links(false)}
              </div>

              {sidebarFooter && (
                <div className="shrink-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{sidebarFooter}</div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* ========================================
          KONTEN DASHBOARD
      ======================================== */}
      <div
        className={cn(
          "page-bg-fresh transition-[padding] duration-300 motion-reduce:transition-none",
          collapsed ? "lg:pl-[76px]" : "lg:pl-56"
        )}
      >
        {/* Topbar */}
        <div className="sticky top-0 z-[50]">
          {topBanner}

          <header className="flex h-16 items-center gap-2 border-b border-emerald-200/60 bg-background/80 px-3 shadow-sm shadow-emerald-900/[0.03] backdrop-blur-xl dark:border-emerald-900/40 sm:gap-3 sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 shrink-0 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu"
          >
            <Menu />
          </Button>

          {/* Logo merek tetap tampil di HP (sidebar tersembunyi) */}
          <Logo compact to={logoTo} className="min-h-11 shrink-0 lg:hidden" />

          <div className="min-w-0 shrink">
            <p className="max-w-[120px] break-words text-[13px] font-bold leading-tight min-[420px]:max-w-[180px] sm:max-w-none sm:text-sm">
              {current?.label ?? "Dashboard"}
            </p>
          </div>

          {!showGlobalSearch && <div className="flex-1" />}
          {showGlobalSearch && <div className="flex-1 sm:hidden" />}

          {showGlobalSearch && (
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 shrink-0 sm:hidden"
              onClick={() => setMobileSearchOpen((open) => !open)}
              aria-label={mobileSearchOpen ? "Tutup pencarian" : "Cari materi atau paket ujian"}
              aria-expanded={mobileSearchOpen}
            >
              {mobileSearchOpen ? <X /> : <Search />}
            </Button>
          )}

          {showGlobalSearch && (
            <GlobalSearch
              variant="student"
              className="mx-auto hidden w-full max-w-md flex-1 sm:block"
            />
          )}

          {/* Notifikasi pengumuman (siswa saja) */}
          {showAnnouncements && (
          <DropdownMenu
            open={notificationsOpen}
            onOpenChange={(open) => {
              setNotificationsOpen(open);

              if (open) {
                void loadAnnouncements();
              }
            }}
          >
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={
                  unreadCount > 0
                    ? `${unreadCount} notifikasi belum dibaca`
                    : "Notifikasi"
                }
                className="relative h-11 w-11 shrink-0"
              >
                <Bell className="h-[18px] w-[18px]" />

                {unreadCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-background">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              align="end"
              className="max-h-[min(480px,75vh)] w-[350px] max-w-[calc(100vw-2rem)] overflow-y-auto border-emerald-200/70 p-0 shadow-xl shadow-emerald-900/10 dark:border-emerald-900/50"
            >
              <div className="flex items-center justify-between bg-gradient-to-r from-emerald-50/80 to-transparent px-4 py-3 dark:from-emerald-950/40">
                <div>
                  <p className="text-sm font-bold">Notifikasi</p>
                  <p className="text-xs text-muted-foreground">
                    Untuk kamu dan pengumuman umum
                  </p>
                </div>

                {unreadCount > 0 && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    {unreadCount} belum dibaca
                  </span>
                )}
              </div>

              <DropdownMenuSeparator />

              {loadingAnnouncements ? (
                <div className="flex flex-col items-center justify-center gap-2 px-4 py-10">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                  <p className="text-xs text-muted-foreground">
                    Memuat notifikasi...
                  </p>
                </div>
              ) : announcements.length === 0 &&
                personalNotifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                  <Bell className="mb-3 h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-semibold">
                    Belum ada notifikasi
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Kabar untuk kamu dan pengumuman admin akan muncul
                    di sini.
                  </p>
                </div>
              ) : (
                <div className="p-2">
                  {personalNotifications.length > 0 && (
                    <>
                      <div className="flex items-center justify-between px-3 pb-1 pt-2">
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                          <UserRound className="h-3.5 w-3.5" />
                          Untuk Kamu
                        </p>
                        {unreadPersonalCount > 0 && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                            {unreadPersonalCount} belum dibaca
                          </span>
                        )}
                      </div>

                      {personalNotifications.map((notification) => {
                        const isRead = !!notification.read_at;

                        return (
                          <button
                            key={notification.id}
                            type="button"
                            onClick={() => {
                              openPersonal(notification);
                              setNotificationsOpen(false);
                            }}
                            className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-amber-50 dark:hover:bg-amber-950/50"
                          >
                            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                              <Gift className="h-4 w-4" />
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p
                                  className={cn(
                                    "line-clamp-2 text-sm",
                                    isRead
                                      ? "font-medium text-muted-foreground"
                                      : "font-bold text-foreground"
                                  )}
                                >
                                  {notification.title}
                                </p>

                                {!isRead && (
                                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
                                )}
                              </div>

                              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                                {notification.body}
                              </p>

                              <div className="mt-2 flex items-center gap-2">
                                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                  Pribadi
                                </span>

                                <span className="text-[10px] text-muted-foreground">
                                  {formatDate(notification.created_at)}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </>
                  )}

                  {announcements.length > 0 && (
                    <>
                      <div className="flex items-center justify-between px-3 pb-1 pt-3">
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                          <Megaphone className="h-3.5 w-3.5" />
                          Pengumuman Umum
                        </p>
                        {unreadAnnouncementCount > 0 && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            {unreadAnnouncementCount} belum dibaca
                          </span>
                        )}
                      </div>

                  {announcements.map((announcement) => {
                    const isRead = readIds.includes(announcement.id);

                    return (
                      <button
                        key={announcement.id}
                        type="button"
                        onClick={() => {
                          openAnnouncement(announcement);
                          setNotificationsOpen(false);
                        }}
                        className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                      >
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          <Megaphone className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={cn(
                                "line-clamp-2 text-sm",
                                isRead
                                  ? "font-medium text-muted-foreground"
                                  : "font-bold text-foreground"
                              )}
                            >
                              {announcement.title}
                            </p>

                            {!isRead && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
                            )}
                          </div>

                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {announcement.content}
                          </p>

                          <div className="mt-2 flex items-center gap-2">
                            <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {announcement.category}
                            </span>

                            <span className="text-[10px] text-muted-foreground">
                              {formatDate(announcement.published_at)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                    </>
                  )}
                </div>
              )}

              <DropdownMenuSeparator />

              <div className="flex items-center justify-center gap-2 px-3 py-2.5 text-center text-xs text-muted-foreground">
                <CheckCheck className="h-3.5 w-3.5 shrink-0" />
                Notifikasi pribadi hanya untuk kamu dan hilang 1 hari
                setelah dibaca.
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
          )}

          {/* Mode gelap di HP pindah ke menu avatar; desktop tetap di header */}
          <span className="hidden sm:block">
            <ThemeToggle />
          </span>
          {topbarRight}
          </header>

          {showGlobalSearch && mobileSearchOpen && (
            <div className="border-b border-emerald-200/60 bg-background/95 px-3 pb-3 pt-2 backdrop-blur-xl dark:border-emerald-900/40 sm:hidden">
              <GlobalSearch variant="student" autoFocus className="w-full" />
            </div>
          )}
        </div>

        {/* Halaman */}
        <main
          className={cn(
            "mx-auto w-full max-w-[1600px] px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8",
            // FAB siswa: chat bottom-4 h-12 (atas 64px) + promo
            // bottom-20 h-12 di HP (atas 128px) / sm:bottom-24
            // tinggi +-52px (atas +-148px). Padding bawah harus
            // melewati tepi atas FAB tertinggi + margin, kalau
            // tidak progres/isi terakhir tertutup di akhir gulir.
            // Tanpa FAB (admin) cukup pb-28 / sm:pb-8 seperti semula.
            reserveFabSpace ? "pb-36 sm:pb-40" : "pb-28 sm:pb-8"
          )}
        >
          <RouteBreadcrumb className="mb-4 empty:hidden sm:mb-5" />
          <Outlet />

          <footer className="mt-10 border-t border-slate-200/70 pt-4 text-center text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
            GradeUp — Naik Kelas Lebih Cepat · © 2026
          </footer>
        </main>
      </div>

      {/* ========================================
          DETAIL PENGUMUMAN
      ======================================== */}
      <Dialog
        open={!!selectedAnnouncement}
        onOpenChange={(open) => {
          if (!open) setSelectedAnnouncement(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto border-emerald-200/70 dark:border-emerald-900/50 sm:max-w-lg">
          {selectedAnnouncement && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent"
              />

              <DialogHeader>
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    <Megaphone className="h-5 w-5" />
                  </span>

                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                    {selectedAnnouncement.category}
                  </span>
                </div>

                <DialogTitle className="text-left text-xl">
                  {selectedAnnouncement.title}
                </DialogTitle>

                <DialogDescription className="flex items-center gap-1.5 text-left">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {formatDate(selectedAnnouncement.published_at)}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-foreground">
                {selectedAnnouncement.content}
              </div>

              <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                <CheckCheck className="h-4 w-4 shrink-0" />
                Pengumuman ini telah ditandai sebagai sudah dibaca.
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ========================================
          DETAIL NOTIFIKASI PRIBADI
      ======================================== */}
      <Dialog
        open={!!selectedPersonal}
        onOpenChange={(open) => {
          if (!open) setSelectedPersonal(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto border-amber-200/70 dark:border-amber-900/50 sm:max-w-lg">
          {selectedPersonal && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent"
              />

              <DialogHeader>
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                    <Gift className="h-5 w-5" />
                  </span>

                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                    Untuk Kamu
                  </span>
                </div>

                <DialogTitle className="text-left text-xl">
                  {selectedPersonal.title}
                </DialogTitle>

                <DialogDescription className="flex items-center gap-1.5 text-left">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {formatDate(selectedPersonal.created_at)}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-foreground">
                {selectedPersonal.body}
              </div>

              {selectedPersonal.link_path && (
                <NavLink
                  to={selectedPersonal.link_path}
                  onClick={() => setSelectedPersonal(null)}
                  className="mt-3 inline-flex w-fit items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  Lihat Selengkapnya
                </NavLink>
              )}

              <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                <CheckCheck className="h-4 w-4 shrink-0" />
                Notifikasi pribadi ini hanya untuk kamu dan akan hilang
                otomatis 1 hari setelah dibaca.
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
