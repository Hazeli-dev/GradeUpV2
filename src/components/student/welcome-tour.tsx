import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  ClipboardList,
  Compass,
  Crown,
  GraduationCap,
  Medal,
  PartyPopper,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  EDUCATION_ONBOARDING_DONE_EVENT,
  OPEN_WELCOME_TOUR_EVENT,
  TOUR_CLOSE_MOBILE_MENU_EVENT,
  TOUR_OPEN_MOBILE_MENU_EVENT,
  WELCOME_TOUR_REPLAY_KEY,
} from "@/constants";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

export { OPEN_WELCOME_TOUR_EVENT };

/**
 * Tur panduan interaktif untuk siswa baru daftar.
 *
 * - Otomatis hanya sekali: siswa (bukan admin) berumur akun <= 7 hari,
 *   pertama masuk Overview (/dashboard), belum pernah melihatnya
 *   (penanda localStorage per user ID), dan sesudah ajakan onboarding
 *   jenjang/kelas selesai/ditunda bila ajakan itu sedang tampil.
 *   Akun lama atau umur akun yang tidak dapat dipastikan tidak
 *   diganggu; mereka ditandai agar tidak diperiksa berulang.
 * - Langkah menyorot menu asli di sidebar (atribut data-tour). Di HP
 *   drawer menu dibuka otomatis selama langkah menu, lalu ditutup
 *   lagi saat tur selesai/dilewati. Bila elemen target tidak terlihat
 *   (mis. tombol Upgrade Premium pada akun Premium), kartu tampil
 *   rapi di tengah/bawah layar tanpa sorotan.
 * - Bisa diputar ulang kapan saja dari menu Panduan: halaman Panduan
 *   menulis penanda sessionStorage WELCOME_TOUR_REPLAY_KEY sebelum
 *   navigasi, lalu komponen ini membacanya saat tiba di Overview.
 *   Pemutaran ulang mengabaikan penanda localStorage, umur akun, dan
 *   onboarding. (Cara lama — event sesaat + timer 500 ms di dalam
 *   effect yang bergantung pada state profil — terbukti gagal di
 *   live: memuat profil mengubah state, cleanup effect membatalkan
 *   timer pembuka, dan tur tidak pernah tampil.)
 * - Ringan: komponen sendiri tanpa library tur, tanpa gambar, dan
 *   tanpa permintaan jaringan baru (memakai sesi lokal + profil yang
 *   memang sudah dibaca komponen ini sebelumnya).
 */

const MAX_ACCOUNT_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** Toleransi selisih jam perangkat/server saat akun baru dibuat. */
const CLOCK_SKEW_MS = 24 * 60 * 60 * 1000;
/** Jeda agar banner onboarding jenjang/kelas sempat memutuskan tampil. */
const ONBOARDING_SETTLE_MS = 1800;

function seenKey(userId: string) {
  return `gradeup-welcome-tour-seen-${userId}`;
}

/** Permintaan putar ulang masih segar (maks. 2 menit) dan belum dipakai. */
function hasPendingReplay(): boolean {
  try {
    const raw = window.sessionStorage.getItem(WELCOME_TOUR_REPLAY_KEY);
    if (!raw) return false;
    const requestedAt = Number(raw);
    return (
      Number.isFinite(requestedAt) && Date.now() - requestedAt < 2 * 60 * 1000
    );
  } catch {
    return false;
  }
}

function clearPendingReplay() {
  try {
    window.sessionStorage.removeItem(WELCOME_TOUR_REPLAY_KEY);
  } catch {
    // Abaikan: penanda kedaluwarsa sendiri sesudah 2 menit.
  }
}

interface TourProfile {
  name: string;
  role: string | null;
  createdAt: string | null;
  educationFilled: boolean;
  isPremium: boolean;
  isPromoRecipient: boolean;
  premiumUntil: string | null;
}

interface TourStep {
  icon: LucideIcon;
  title: string;
  body: string;
  /** Nilai atribut data-tour pada menu yang disorot, bila ada. */
  target?: string;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTarget(target: string): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(
    `[data-tour="${target}"]`,
  );
  for (const element of candidates) {
    const rect = element.getBoundingClientRect();
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth
    ) {
      return element;
    }
  }
  return null;
}

export function WelcomeTour() {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<TourProfile | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === "undefined" ? 1280 : window.innerWidth,
    height: typeof window === "undefined" ? 800 : window.innerHeight,
  }));

  const cardRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const autoStateRef = useRef<"idle" | "checking" | "done">("idle");
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  const profileRef = useRef<TourProfile | null>(null);
  const replayTimerRef = useRef<number | undefined>(undefined);
  /** Cadangan di memori bila sessionStorage tidak tersedia. */
  const replayRequestedRef = useRef(false);

  const markSeen = useCallback((uid: string | null) => {
    if (!uid) return;
    try {
      window.localStorage.setItem(seenKey(uid), new Date().toISOString());
    } catch {
      // Penanda gagal disimpan: tur mungkin muncul lagi, tidak fatal.
    }
  }, []);

  const close = useCallback(() => {
    if (userId) {
      markSeen(userId);
    } else {
      // ID belum sempat masuk state (tur dibuka sebelum profil
      // selesai dimuat): ambil dari sesi lokal agar penanda tetap
      // tertulis saat Lewati/Selesai/Escape.
      void supabase.auth
        .getSession()
        .then(({ data: { session } }) => markSeen(session?.user?.id ?? null))
        .catch(() => undefined);
    }
    window.dispatchEvent(new Event(TOUR_CLOSE_MOBILE_MENU_EVENT));
    setOpen(false);
    setStep(0);
    setRect(null);
    // Pastikan halaman tidak terkunci gulir sesudah tur ditutup,
    // apa pun urutan efek drawer HP dan tur.
    window.setTimeout(() => {
      document.body.style.overflow = "";
    }, 0);
    previouslyFocusedRef.current?.focus?.();
  }, [markSeen, userId]);

  const loadProfile = useCallback(
    async (uid: string): Promise<TourProfile | null> => {
      const { data } = await supabase
        .from("profiles")
        .select(
          "full_name, name, role, created_at, education_level, grade, is_premium, premium_until",
        )
        .eq("id", uid)
        .maybeSingle();
      if (!data) return null;

      const { data: claim } = await supabase
        .from("first100_promo_claims")
        .select("premium_until")
        .eq("user_id", uid)
        .maybeSingle();

      const loaded: TourProfile = {
        name: data.full_name || data.name || "",
        role: data.role ?? null,
        createdAt: data.created_at ?? null,
        educationFilled: Boolean(data.education_level && data.grade),
        isPremium: Boolean(data.is_premium || claim),
        isPromoRecipient: Boolean(claim),
        premiumUntil: claim?.premium_until ?? data.premium_until ?? null,
      };
      profileRef.current = loaded;
      setProfile(loaded);
      return loaded;
    },
    [],
  );

  const openTour = useCallback(() => {
    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setStep(0);
    setRect(null);
    setOpen(true);
  }, []);

  // Putar ulang dari menu Panduan: abaikan penanda localStorage,
  // umur akun, dan onboarding. Permintaan dibaca dari sessionStorage
  // setiap kali tiba di Overview, jadi tidak bisa hilang saat
  // navigasi dan tidak kalah balapan dengan perubahan state profil
  // (timer disimpan di ref dan hanya dibatalkan saat unmount).
  const startReplay = useCallback(() => {
    replayRequestedRef.current = false;
    clearPendingReplay();
    // Profil dimuat sejajar untuk personalisasi teks; tur dibuka
    // tanpa menunggu jaringan agar pasti tampil.
    if (!profileRef.current) {
      void (async () => {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session?.user) {
            setUserId(session.user.id);
            await loadProfile(session.user.id);
          }
        } catch {
          // Profil gagal dimuat: tur tetap tampil dengan teks umum.
        }
      })();
    }
    if (replayTimerRef.current !== undefined) {
      window.clearTimeout(replayTimerRef.current);
    }
    // Jeda singkat agar Overview dan menu samping selesai dirender.
    replayTimerRef.current = window.setTimeout(openTour, 350);
  }, [loadProfile, openTour]);

  // Tiba di Overview dengan penanda putar ulang -> buka tur.
  useEffect(() => {
    if (location.pathname !== "/dashboard") return;
    if (hasPendingReplay() || replayRequestedRef.current) startReplay();
  }, [location.pathname, startReplay]);

  // Event dari Panduan: tulis penanda (bila belum) lalu arahkan ke
  // Overview; bila sudah di Overview, langsung mulai. Effect ini
  // tidak bergantung pada state profil sehingga cleanup-nya tidak
  // pernah membatalkan pembukaan tur.
  useEffect(() => {
    const handler = () => {
      try {
        window.sessionStorage.setItem(
          WELCOME_TOUR_REPLAY_KEY,
          String(Date.now()),
        );
      } catch {
        // Tanpa sessionStorage, penanda di memori menjadi cadangan
        // selama komponen tur masih terpasang.
        replayRequestedRef.current = true;
      }
      if (pathnameRef.current !== "/dashboard") {
        navigate("/dashboard");
      } else {
        startReplay();
      }
    };
    window.addEventListener(OPEN_WELCOME_TOUR_EVENT, handler);
    return () => {
      window.removeEventListener(OPEN_WELCOME_TOUR_EVENT, handler);
    };
  }, [navigate, startReplay]);

  // Timer putar ulang hanya dibatalkan saat komponen dilepas.
  useEffect(
    () => () => {
      if (replayTimerRef.current !== undefined) {
        window.clearTimeout(replayTimerRef.current);
      }
    },
    [],
  );

  // Kemunculan otomatis untuk siswa baru, hanya di Overview.
  useEffect(() => {
    if (location.pathname !== "/dashboard" || autoStateRef.current !== "idle") {
      return;
    }
    // Putar ulang dari Panduan sedang ditangani effect di atas;
    // pemeriksaan otomatis tidak boleh ikut campur.
    if (hasPendingReplay() || replayRequestedRef.current) return;
    autoStateRef.current = "checking";
    let cancelled = false;
    let timer: number | undefined;
    let onboardingHandler: (() => void) | null = null;

    async function check() {
      try {
        // getSession membaca cache lokal (tanpa request jaringan).
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user || cancelled) {
          // Sesi belum siap: jangan kunci selamanya, coba lagi
          // pada kunjungan Overview berikutnya.
          if (!cancelled) autoStateRef.current = "idle";
          return;
        }
        const uid = session.user.id;
        setUserId(uid);

        try {
          if (window.localStorage.getItem(seenKey(uid))) {
            autoStateRef.current = "done";
            return;
          }
        } catch {
          // Lanjut tanpa penanda; umur akun tetap menjadi penjaga.
        }

        const loaded = await loadProfile(uid);
        if (!loaded || cancelled) {
          // Profil gagal dimuat (mis. jaringan): coba lagi nanti,
          // jangan tandai selesai dan jangan tulis penanda.
          if (!cancelled) autoStateRef.current = "idle";
          return;
        }

        if (loaded.role !== "student") {
          autoStateRef.current = "done";
          return;
        }

        const createdAt = loaded.createdAt
          ? new Date(loaded.createdAt).getTime()
          : NaN;
        const age = Date.now() - createdAt;
        if (
          !Number.isFinite(createdAt) ||
          age > MAX_ACCOUNT_AGE_MS ||
          age < -CLOCK_SKEW_MS
        ) {
          // Akun lama / umur tidak pasti: jangan ganggu, tandai saja.
          markSeen(uid);
          autoStateRef.current = "done";
          return;
        }

        let onboardingPolls = 0;
        const maybeOpen = () => {
          if (cancelled || pathnameRef.current !== "/dashboard") return;
          // Onboarding jenjang/kelas didahulukan: bila ajakannya
          // sedang tampil, tur menunggu sampai disimpan/ditunda.
          const onboardingVisible = document.querySelector(
            "[data-gradeup-education-onboarding]",
          );
          if (
            !onboardingVisible &&
            !loaded.educationFilled &&
            onboardingPolls < 4
          ) {
            // Banner onboarding memutuskan tampil belakangan
            // (sesudah banner lain). Beri masa tenggang singkat
            // agar tur tidak menimpa ajakan itu; bila banner tidak
            // kunjung tampil (ditunda/ditahan banner lain), tur
            // tetap dibuka sesudah masa tenggang — tidak terkunci.
            onboardingPolls += 1;
            timer = window.setTimeout(maybeOpen, 500);
            return;
          }
          if (onboardingVisible && !loaded.educationFilled) {
            onboardingHandler = () => {
              timer = window.setTimeout(() => {
                if (!cancelled && pathnameRef.current === "/dashboard") {
                  autoStateRef.current = "done";
                  openTour();
                }
              }, 500);
            };
            window.addEventListener(
              EDUCATION_ONBOARDING_DONE_EVENT,
              onboardingHandler,
              { once: true },
            );
            return;
          }
          autoStateRef.current = "done";
          openTour();
        };

        timer = window.setTimeout(maybeOpen, ONBOARDING_SETTLE_MS);
      } catch (error) {
        console.error("Gagal memeriksa tur panduan siswa baru:", error);
        if (!cancelled) autoStateRef.current = "idle";
      }
    }

    void check();
    return () => {
      cancelled = true;
      // Pindah halaman sebelum tur sempat tampil: coba lagi saat
      // kembali ke Overview pada sesi yang sama.
      if (autoStateRef.current === "checking") {
        autoStateRef.current = "idle";
      }
      if (timer !== undefined) window.clearTimeout(timer);
      if (onboardingHandler) {
        window.removeEventListener(
          EDUCATION_ONBOARDING_DONE_EVENT,
          onboardingHandler,
        );
      }
    };
  }, [loadProfile, location.pathname, markSeen, openTour]);

  const premiumUntilLabel = profile?.premiumUntil
    ? new Date(profile.premiumUntil).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  const steps = useMemo<TourStep[]>(() => {
    const welcomeBody = profile?.isPromoRecipient
      ? `Kabar baik: kamu termasuk 100 pendaftar pertama, jadi Premium gratis 1 bulan sudah aktif di akunmu${premiumUntilLabel ? ` sampai ${premiumUntilLabel}` : ""}. Tur singkat ini menunjukkan menu-menu penting di GradeUp.`
      : "Senang kamu bergabung di GradeUp! Tur singkat ini menunjukkan menu-menu penting supaya kamu tahu harus mulai dari mana. Kamu bisa melewatinya kapan saja.";
    return [
      {
        icon: PartyPopper,
        title: profile?.name
          ? `Selamat datang di GradeUp, ${profile.name}!`
          : "Selamat datang di GradeUp!",
        body: welcomeBody,
      },
      {
        icon: BookOpen,
        title: "Materi Belajar",
        body: profile?.educationFilled
          ? "Di menu ini kamu belajar materi terstruktur sesuai jenjang dan kelasmu. Mulailah dari materi yang direkomendasikan untuk kelasmu."
          : "Di menu ini kamu belajar materi terstruktur sesuai jenjang dan kelasmu. Lengkapi dulu jenjang dan kelasmu di dashboard agar rekomendasinya tepat.",
        target: "materi-belajar",
      },
      {
        icon: GraduationCap,
        title: "Persiapan TKA",
        body: "Menu ini untuk berlatih menghadapi Tes Kemampuan Akademik (TKA) SD, SMP, dan SMA: Matematika dan Bahasa Indonesia, ditambah Bahasa Inggris untuk SMA. Ada jatah 1 latihan + tryout ANCHOR per mapel-jenjang yang bisa dicoba gratis, selebihnya untuk Premium.",
        target: "persiapan-tka",
      },
      {
        icon: ClipboardList,
        title: "Paket Ujian",
        body: "Di sini kamu mengerjakan latihan dan tryout untuk menguji pemahamanmu, lengkap dengan hasil dan pembahasannya. Paket ujian umumnya untuk Premium, jadi perhatikan tanda pada setiap paket.",
        target: "paket-ujian",
      },
      {
        icon: Compass,
        title: "Pusat Belajar",
        body: "Pusat Belajar membantumu mengatur dan melanjutkan kegiatan belajarmu dari satu tempat. Buka menu ini saat kamu ingin tahu langkah belajar berikutnya.",
        target: "pusat-belajar",
      },
      {
        icon: Medal,
        title: "Pencapaian dan Papan Peringkat",
        body: "Belajar dan mengerjakan ujian memberimu XP serta badge di menu Pencapaian. Di menu Papan Peringkat, kamu bisa melihat posisimu dibandingkan dengan siswa lain.",
        target: "pencapaian",
      },
      {
        icon: Crown,
        title: profile?.isPremium
          ? "Premium aktif, selamat belajar!"
          : "Upgrade Premium, lalu mulai belajar",
        body: profile?.isPremium
          ? "Premium kamu sudah aktif, jadi materi dan paket ujian bisa kamu buka. Tur selesai — yuk mulai dari menu Materi Belajar!"
          : "Menu Upgrade Premium membuka seluruh materi dan paket ujian berbayar. Tur selesai — yuk mulai dari Materi Belajar, atau coba jatah gratis di Persiapan TKA!",
        target: profile?.isPremium ? undefined : "upgrade-premium",
      },
    ];
  }, [premiumUntilLabel, profile]);

  const current = steps[step];
  const isLast = step === steps.length - 1;

  // Sorotan target, drawer HP, fokus, dan kunci gulir selama tur.
  useEffect(() => {
    if (!open) return;
    const target = current.target;
    const isMobile = window.innerWidth < 1024;
    if (isMobile) {
      window.dispatchEvent(
        new Event(
          target
            ? TOUR_OPEN_MOBILE_MENU_EVENT
            : TOUR_CLOSE_MOBILE_MENU_EVENT,
        ),
      );
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const measure = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      if (!target) {
        setRect(null);
        return;
      }
      const element = findVisibleTarget(target);
      if (!element) {
        setRect(null);
        return;
      }
      const r = element.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };

    let scrolled = false;
    const locate = () => {
      if (target && !scrolled) {
        const element = findVisibleTarget(target);
        if (element) {
          scrolled = true;
          // Di HP target digeser ke atas drawer agar tidak tertutup
          // kartu tur di bagian bawah layar.
          element.scrollIntoView({
            block: window.innerWidth < 1024 ? "start" : "center",
            behavior: reducedMotion ? "auto" : "smooth",
          });
        }
      }
      measure();
    };

    // Drawer HP butuh waktu render; ukur beberapa kali di awal langkah.
    const timers = [0, 120, 380, 700].map((delay) =>
      window.setTimeout(locate, delay),
    );
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    cardRef.current?.focus();

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [current.target, open, step]);

  // Escape untuk melewati, Tab berputar di dalam kartu tur.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !cardRef.current) return;
      const focusable = cardRef.current.querySelectorAll<HTMLElement>(
        "button:not([disabled])",
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, open]);

  if (!open) return null;

  const Icon = current.icon;
  const isMobile = viewport.width < 1024;
  const pad = 6;
  const hole = rect
    ? {
        top: Math.max(0, rect.top - pad),
        left: Math.max(0, rect.left - pad),
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }
    : null;

  const cardStyle: CSSProperties = isMobile
    ? {
        left: 12,
        right: 12,
        bottom: 12,
        maxHeight: "calc(100dvh - 24px)",
      }
    : hole
      ? {
          width: 360,
          left: Math.min(hole.left + hole.width + 20, viewport.width - 380),
          top: Math.min(
            Math.max(16, hole.top - 24),
            Math.max(16, viewport.height - 360),
          ),
          maxHeight: "calc(100dvh - 32px)",
        }
      : {
          width: "min(420px, calc(100vw - 32px))",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          maxHeight: "calc(100dvh - 32px)",
        };

  const overlayClass = "fixed z-[90] bg-slate-950/60";

  return (
    <div className="fixed inset-0 z-[90]">
      {/* Lapisan penggelap; empat panel menyisakan lubang sorotan dan
          menahan klik agar menu di belakang tidak tertekan. */}
      {hole ? (
        <>
          <div
            aria-hidden="true"
            className={overlayClass}
            style={{ top: 0, left: 0, right: 0, height: hole.top }}
          />
          <div
            aria-hidden="true"
            className={overlayClass}
            style={{
              top: hole.top + hole.height,
              left: 0,
              right: 0,
              bottom: 0,
            }}
          />
          <div
            aria-hidden="true"
            className={overlayClass}
            style={{
              top: hole.top,
              left: 0,
              width: hole.left,
              height: hole.height,
            }}
          />
          <div
            aria-hidden="true"
            className={overlayClass}
            style={{
              top: hole.top,
              left: hole.left + hole.width,
              right: 0,
              height: hole.height,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[91] rounded-2xl border-[3px] border-amber-400 shadow-[0_0_0_4px_rgba(245,158,11,0.35)] transition-all duration-300 motion-reduce:transition-none"
            style={hole}
          />
        </>
      ) : (
        <div aria-hidden="true" className={cn(overlayClass, "inset-0")} />
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Tur panduan GradeUp, langkah ${step + 1} dari ${steps.length}: ${current.title}`}
        tabIndex={-1}
        style={cardStyle}
        className="fixed z-[92] overflow-y-auto rounded-3xl border border-emerald-900/10 bg-gradient-to-b from-[#fdf6e3] to-emerald-50 p-5 shadow-2xl outline-none dark:border-emerald-400/15 dark:from-slate-900 dark:to-[#0a1f1b] sm:p-6"
      >
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29]">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-teal-800 dark:text-emerald-300">
              Langkah {step + 1} dari {steps.length}
            </p>
            <h2 className="mt-1 text-lg font-black leading-snug text-slate-900 dark:text-white">
              {current.title}
            </h2>
          </div>
        </div>

        <p
          aria-live="polite"
          className="mt-3 text-sm leading-7 text-slate-700 dark:text-slate-200"
        >
          {current.body}
        </p>
        {current.target && !hole && (
          <p className="mt-2 text-sm font-semibold leading-6 text-teal-800 dark:text-emerald-300">
            Cari menu “{current.title}” di menu samping
            {isMobile ? " (ketuk tombol menu di kiri atas)" : ""}.
          </p>
        )}

        <div
          role="progressbar"
          aria-label="Kemajuan tur panduan"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={step + 1}
          className="mt-4 h-2 overflow-hidden rounded-full bg-emerald-200/80 dark:bg-emerald-900"
        >
          <div
            className="h-full rounded-full bg-teal-700 transition-all duration-300 motion-reduce:transition-none dark:bg-emerald-400"
            style={{ width: `${((step + 1) / steps.length) * 100}%` }}
          />
        </div>
        <div
          aria-hidden="true"
          className="mt-2 flex items-center justify-center gap-1.5"
        >
          {steps.map((item, itemIndex) => (
            <span
              key={item.title}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
                itemIndex === step
                  ? "w-6 bg-teal-700 dark:bg-emerald-400"
                  : "w-1.5 bg-emerald-300 dark:bg-emerald-800",
              )}
            />
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            className="min-h-11 px-4"
            onClick={close}
          >
            Lewati
          </Button>
          <div className="flex gap-2">
            {step > 0 && (
              <Button
                variant="outline"
                className="min-h-11 px-4"
                onClick={() => setStep(step - 1)}
              >
                Kembali
              </Button>
            )}
            <Button
              className="min-h-11 px-5"
              onClick={() => {
                if (isLast) {
                  close();
                  navigate("/dashboard/courses");
                } else {
                  setStep(step + 1);
                }
              }}
            >
              {isLast ? "Selesai, Mulai Belajar" : "Lanjut"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
