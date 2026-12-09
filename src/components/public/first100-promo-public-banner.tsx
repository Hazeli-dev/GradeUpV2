import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Gift } from "lucide-react";

import { supabase } from "@/lib/supabase";

interface PromoPublicStatus {
  enabled: boolean;
  quota: number;
  days: number;
  claimed: number;
  remaining: number;
}

/**
 * Banner promo 100 pendaftar pertama untuk halaman publik
 * (beranda, halaman harga, halaman daftar).
 *
 * Angka sisa kuota nyata dari RPC publik
 * get_first100_promo_public_status (hanya agregat, tanpa data
 * penerima), dimuat sekali tiap halaman dibuka, tanpa polling.
 *
 * Banner TIDAK tampil sama sekali bila promo nonaktif, kuota
 * habis, RPC belum tersedia/gagal, atau pengunjung sudah login
 * sebagai pengguna Premium aktif — tidak ada angka karangan dan
 * tidak ada pesan "kuota habis" yang membingungkan.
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
  const [status, setStatus] = useState<PromoPublicStatus | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const { data, error } = await supabase.rpc(
          "get_first100_promo_public_status",
        );

        if (cancelled || error || !data) return;

        const found = data as PromoPublicStatus;
        if (!found.enabled || !(found.remaining > 0)) return;

        // Pengguna yang sudah login dan Premium-nya masih aktif
        // tidak perlu melihat ajakan daftar ini.
        const {
          data: { session },
        } = await supabase.auth.getSession();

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

          if (premiumActive) return;
        }

        if (cancelled) return;
        setStatus(found);
        // Muncul halus sesudah data nyata tiba, tanpa menggeser
        // konten utama secara kasar.
        requestAnimationFrame(() => {
          if (!cancelled) setVisible(true);
        });
      } catch (error) {
        console.error("Gagal memuat status promo pendaftar pertama:", error);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!status) return null;

  const durationLabel =
    status.days === 30 ? "1 bulan" : `${status.days} hari`;

  return (
    <div
      role="status"
      className={`transition-all duration-500 ease-out ${
        visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
      } ${className}`}
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-300/70 bg-gradient-to-r from-emerald-100/90 via-[#fdf6e3]/90 to-emerald-100/90 px-5 py-4 text-center shadow-[0_18px_45px_-25px_rgba(6,78,59,0.55)] dark:border-emerald-800/60 dark:from-emerald-950/70 dark:via-emerald-900/50 dark:to-emerald-950/70 sm:flex-row sm:text-left">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29]">
          <Gift className="h-5 w-5" />
        </span>

        <p className="min-w-0 flex-1 text-sm leading-6 text-slate-700 dark:text-slate-200">
          <span className="font-black text-teal-900 dark:text-emerald-200">
            {status.quota} pendaftar pertama gratis Premium {durationLabel}
          </span>{" "}
          — sisa{" "}
          <span className="font-black text-teal-800 dark:text-emerald-300">
            {status.remaining} kuota
          </span>
          , langsung aktif setelah daftar.
        </p>

        {!compact && (
          <Link
            to="/register"
            className="inline-flex h-10 shrink-0 items-center rounded-xl bg-teal-700 px-5 text-sm font-bold text-white shadow-lg shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            Daftar Gratis
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
