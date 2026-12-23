import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Gift, Users } from "lucide-react";

import { supabase } from "@/lib/supabase";

interface PromoPublicStatus {
  enabled: boolean;
  quota: number;
  days: number;
  claimed: number;
  remaining: number;
}

interface ReferralPhase2Status {
  enabled: boolean;
  invited_days: number;
  referrer_days: number;
  signup_days?: number;
  ends_at?: string | null;
}

type BannerState =
  | { kind: "first100"; quota: number; days: number }
  | {
      kind: "referral";
      invitedDays: number;
      referrerDays: number;
      signupDays: number;
      endsLabel: string;
      loggedIn: boolean;
    };

/**
 * Banner promo halaman publik (beranda, halaman harga, halaman
 * daftar) yang mengikuti keadaan promo sebenarnya di database:
 *
 * 1. Selama kuota promo 100 pendaftar pertama masih ada, tampil
 *    info Premium gratis 30 hari. Angka sisa kuota TIDAK
 *    ditampilkan; cukup disebutkan kuotanya tinggal sedikit lagi.
 * 2. Begitu kuota habis dan referral fase 2 aktif (aktif otomatis
 *    pada transaksi klaim terakhir), banner yang sama berganti
 *    info fase 2: pendaftar baru Premium gratis 7 hari, lewat
 *    tautan referral total 14 hari (tidak ditumpuk), pengundang
 *    dapat 7 hari sesudah temannya mengisi kelas dan
 *    menyelesaikan satu paket ujian pertamanya di menu
 *    Paket Ujian (bukan latihan/checkpoint di dalam kursus),
 *    sampai 21 Jan 2027.
 *
 * Status dimuat dari RPC publik (hanya agregat, tanpa data
 * penerima) tiap halaman dibuka dan tiap jendela kembali fokus,
 * tanpa polling berkala. Banner tidak tampil bila kedua promo
 * tidak aktif atau RPC gagal — tidak ada janji karangan.
 * Info promo 100 disembunyikan dari pengguna Premium aktif;
 * info referral tetap tampil untuk pengguna login karena mereka
 * yang bisa mengundang teman.
 *
 * `compact` dipakai di halaman daftar: tanpa tombol karena
 * pengunjung sudah berada di formulir pendaftaran.
 */
export function First100PromoPublicBanner({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [promoResult, referralResult] = await Promise.all([
          supabase.rpc("get_first100_promo_public_status"),
          supabase.rpc("get_referral_phase2_status"),
        ]);

        if (cancelled) return;

        const promo = promoResult.data as PromoPublicStatus | null;
        const referral =
          referralResult.data as ReferralPhase2Status | null;

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (cancelled) return;

        if (promo?.enabled && promo.remaining > 0) {
          // Pengguna yang sudah login dan Premium-nya masih aktif
          // tidak perlu melihat ajakan daftar ini.
          if (session?.user) {
            const { data: profile } = await supabase
              .from("profiles")
              .select("is_premium, premium_until")
              .eq("id", session.user.id)
              .maybeSingle();

            const premiumActive =
              profile?.is_premium === true &&
              !!profile.premium_until &&
              new Date(profile.premium_until).getTime() > Date.now();

            if (premiumActive) {
              setBanner(null);
              return;
            }
          }

          if (cancelled) return;
          setBanner({
            kind: "first100",
            quota: promo.quota,
            days: promo.days,
          });
        } else if (referral?.enabled) {
          setBanner({
            kind: "referral",
            invitedDays: referral.invited_days,
            referrerDays: referral.referrer_days,
            signupDays: referral.signup_days ?? 7,
            endsLabel: referral.ends_at
              ? new Date(referral.ends_at).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Jakarta",
                })
              : "",
            loggedIn: !!session?.user,
          });
        } else {
          setBanner(null);
          return;
        }

        // Muncul halus sesudah data nyata tiba, tanpa menggeser
        // konten utama secara kasar.
        requestAnimationFrame(() => {
          if (!cancelled) setVisible(true);
        });
      } catch (error) {
        console.error("Gagal memuat status promo publik:", error);
      }
    }

    void load();
    // Kuota bisa habis selagi halaman terbuka; muat ulang status
    // saat pengunjung kembali ke tab ini agar info promo berganti
    // ke referral tanpa polling berkala.
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  if (!banner) return null;

  const isReferral = banner.kind === "referral";
  const durationLabel =
    banner.kind === "first100" && banner.days === 30
      ? "1 bulan"
      : banner.kind === "first100"
        ? `${banner.days} hari`
        : "";

  return (
    <div
      role="status"
      className={`transition-all duration-500 ease-out ${
        visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
      } ${className}`}
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-300/70 bg-gradient-to-r from-emerald-100/90 via-[#fdf6e3]/90 to-emerald-100/90 px-5 py-4 text-center shadow-[0_18px_45px_-25px_rgba(6,78,59,0.55)] dark:border-emerald-800/60 dark:from-emerald-950/70 dark:via-emerald-900/50 dark:to-emerald-950/70 sm:flex-row sm:text-left">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29]">
          {isReferral ? (
            <Users className="h-5 w-5" />
          ) : (
            <Gift className="h-5 w-5" />
          )}
        </span>

        {banner.kind === "first100" ? (
          <p className="min-w-0 flex-1 text-sm leading-6 text-slate-700 dark:text-slate-200">
            <span className="font-black text-teal-900 dark:text-emerald-200">
              {banner.quota} pendaftar pertama gratis Premium{" "}
              {durationLabel}
            </span>{" "}
            — kuotanya tinggal sedikit lagi, langsung aktif
            setelah daftar.
          </p>
        ) : (
          <p className="min-w-0 flex-1 text-sm leading-6 text-slate-700 dark:text-slate-200">
            <span className="font-black text-teal-900 dark:text-emerald-200">
              Pendaftar baru gratis Premium {banner.signupDays} hari
            </span>{" "}
            — lewat tautan referral temanmu jadi {banner.invitedDays}{" "}
            hari (tidak ditumpuk). Pengundang dapat Premium{" "}
            {banner.referrerDays} hari sesudah temannya mengisi
            kelas dan menyelesaikan satu paket ujian pertamanya di
            menu Paket Ujian
            {banner.endsLabel
              ? `, berlaku sampai ${banner.endsLabel}`
              : ""}
            .
          </p>
        )}

        {!compact && (
          <Link
            to={
              isReferral && banner.loggedIn
                ? "/dashboard/settings"
                : "/register"
            }
            className="inline-flex h-10 shrink-0 items-center rounded-xl bg-teal-700 px-5 text-sm font-bold text-white shadow-lg shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            {isReferral && banner.loggedIn
              ? "Ambil Tautan Referral"
              : "Daftar Gratis"}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
