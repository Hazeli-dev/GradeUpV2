import { useCallback, useEffect, useState } from "react";
import { Crown, X } from "lucide-react";

import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { supabase } from "@/lib/supabase";

interface PremiumProfile {
  id: string;
  plan: string | null;
  is_premium: boolean | null;
  premium_until: string | null;
}

type BannerKind = "expiring" | "expired";

interface BannerState {
  kind: BannerKind;
  daysLeft: number;
  until: string;
  dismissKey: string;
}

/** Tanggal hari ini di Asia/Jakarta sebagai YYYY-MM-DD. */
function jakartaToday(): string {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  });
}

/** Selisih hari kalender (Asia/Jakarta) dari hari ini ke tanggal target. */
function jakartaDaysUntil(target: Date): number {
  const targetDay = target.toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  });
  const start = Date.parse(`${jakartaToday()}T00:00:00Z`);
  const end = Date.parse(`${targetDay}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Pengingat Premium akan berakhir di dashboard siswa.
 *
 * - Premium aktif berakhir ≤7 hari: banner sisa hari + tanggal
 *   berakhir + tombol Perpanjang. Khusus masa coba 7 hari
 *   pendaftar baru fase 2 (tanpa referral) banner baru tampil
 *   mulai H-3, bukan sejak hari pertama; Premium 14 hari
 *   referral dan berbayar tetap mulai H-7. Bisa ditutup untuk hari itu
 *   (penanda lokal per pengguna + tanggal berakhir + hari),
 *   muncul lagi hari berikutnya, lebih menonjol di H-3 dan H-1.
 * - Premium baru berakhir ≤3 hari lalu dan belum diperpanjang:
 *   banner "sudah berakhir" + tombol Aktifkan Lagi, bisa ditutup
 *   permanen untuk masa berakhir tersebut.
 * - Di luar jendela itu banner tidak tampil sama sekali.
 */
export function PremiumExpiryBanner() {
  const { openUpgrade } = useUpgradeModal();
  const [banner, setBanner] = useState<BannerState | null>(null);

  const load = useCallback(async (
    currentUserId: string | null | undefined = undefined
  ) => {
    try {
      let userId: string | null;

      if (currentUserId === undefined) {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          setBanner(null);
          return;
        }

        userId = user.id;
      } else {
        userId = currentUserId;
      }

      if (!userId) {
        setBanner(null);
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("id, plan, is_premium, premium_until")
        .eq("id", userId)
        .maybeSingle();

      if (error || !data) {
        setBanner(null);
        return;
      }

      const profile = data as PremiumProfile;
      if (
        profile.plan !== "Premium" ||
        profile.is_premium !== true ||
        !profile.premium_until
      ) {
        setBanner(null);
        return;
      }

      const untilDate = new Date(profile.premium_until);
      if (Number.isNaN(untilDate.getTime())) {
        setBanner(null);
        return;
      }

      const daysLeft = jakartaDaysUntil(untilDate);
      const stillActive = untilDate.getTime() > Date.now();

      // Sisa 4-7 hari: tanya server apakah ini masa coba
      // 7 hari fase 2 (jendela H-3) atau Premium lain (H-7).
      // Di luar rentang itu tidak ada panggilan tambahan.
      let reminderWindow = 7;
      if (stillActive && daysLeft > 3 && daysLeft <= 7) {
        const { data: windowDays } = await supabase.rpc(
          "get_my_premium_reminder_window",
        );
        if (typeof windowDays === "number") {
          reminderWindow = windowDays;
        }
      }

      let next: BannerState | null = null;
      if (stillActive && daysLeft <= reminderWindow) {
        next = {
          kind: "expiring",
          daysLeft,
          until: profile.premium_until,
          // Ditutup hanya untuk hari ini; besok muncul lagi.
          dismissKey: `gradeup:premium-expiry-dismissed:${profile.id}:${profile.premium_until}:${jakartaToday()}`,
        };
      } else if (!stillActive && daysLeft >= -3) {
        next = {
          kind: "expired",
          daysLeft,
          until: profile.premium_until,
          // Ditutup permanen untuk masa berakhir ini.
          dismissKey: `gradeup:premium-expired-dismissed:${profile.id}:${profile.premium_until}`,
        };
      }

      if (!next) {
        setBanner(null);
        return;
      }

      try {
        if (window.localStorage.getItem(next.dismissKey)) {
          setBanner(null);
          return;
        }
      } catch {
        // localStorage tidak tersedia: banner tetap tampil.
      }

      setBanner(next);
    } catch (error) {
      console.error("Gagal memuat pengingat Premium:", error);
      setBanner(null);
    }
  }, []);

  useEffect(() => {
    void load();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // Sesi awal sudah dimuat load() di atas; INITIAL_SESSION
      // hanya akan mengulang getUser + query yang sama.
      if (event === "INITIAL_SESSION") return;
      void load(session?.user?.id ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [load]);

  if (!banner) return null;

  const untilLabel = formatDate(banner.until);
  const urgent = banner.kind === "expired" || banner.daysLeft <= 3;

  const message =
    banner.kind === "expired"
      ? `Premium kamu sudah berakhir${untilLabel ? ` pada ${untilLabel}` : ""}. Aktifkan lagi supaya semua materi dan ujian tetap terbuka.`
      : banner.daysLeft <= 0
        ? `Premium kamu berakhir hari ini${untilLabel ? ` (${untilLabel})` : ""}. Perpanjang sekarang supaya belajar tidak terputus.`
        : banner.daysLeft === 1
          ? `Premium kamu berakhir besok${untilLabel ? ` (${untilLabel})` : ""}. Perpanjang sekarang supaya belajar tidak terputus.`
          : `Premium kamu berakhir dalam ${banner.daysLeft} hari${untilLabel ? ` (${untilLabel})` : ""}. Perpanjang kapan saja, masa aktifnya ditambahkan.`;

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(banner.dismissKey, "1");
    } catch {
      // Abaikan: banner tetap ditutup untuk sesi ini.
    }
    setBanner(null);
  };

  return (
    <div
      role="status"
      data-gradeup-top-banner="other"
      className={`relative flex flex-wrap items-center justify-center gap-x-3 gap-y-2 px-10 py-2.5 text-center text-sm font-semibold shadow-sm ${
        urgent
          ? "bg-amber-400 text-amber-950 dark:bg-amber-500 dark:text-amber-950"
          : "bg-emerald-100 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-50"
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0">{message}</span>
      </span>
      <button
        type="button"
        onClick={openUpgrade}
        className={`shrink-0 rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
          urgent
            ? "bg-amber-950 text-amber-50 hover:bg-amber-900"
            : "bg-emerald-700 text-white hover:bg-emerald-800"
        }`}
      >
        {banner.kind === "expired" ? "Aktifkan Lagi" : "Perpanjang"}
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Tutup pengingat Premium"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 opacity-80 transition-colors hover:bg-black/10 hover:opacity-100"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
