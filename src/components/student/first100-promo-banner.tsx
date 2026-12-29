import { useCallback, useEffect, useState } from "react";
import { Gift, X } from "lucide-react";

import { supabase } from "@/lib/supabase";

interface First100Claim {
  user_id: string;
  claimed_at: string;
  premium_until: string;
}

function dismissKey(claim: First100Claim): string {
  return `gradeup:first100-promo-dismissed:${claim.user_id}:${claim.claimed_at}`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Pemberitahuan promo 100 pendaftar pertama untuk siswa penerima.
 * Hanya tampil bila siswa ini benar-benar punya klaim di
 * first100_promo_claims (RLS: hanya klaim sendiri yang terbaca).
 * Bisa ditutup dan tidak muncul lagi sesudah ditutup (penanda
 * lokal per pengguna + klaim). Bila SQL promo belum diterapkan
 * atau siswa bukan penerima, tidak ada banner apa pun.
 */
export function First100PromoBanner() {
  const [claim, setClaim] = useState<First100Claim | null>(null);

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
          setClaim(null);
          return;
        }

        userId = user.id;
      } else {
        userId = currentUserId;
      }

      if (!userId) {
        setClaim(null);
        return;
      }

      const { data, error } = await supabase
        .from("first100_promo_claims")
        .select("user_id, claimed_at, premium_until")
        .eq("user_id", userId)
        .maybeSingle();

      if (error || !data) {
        // Bukan penerima, atau tabel promo belum ada di database:
        // diam-diam tidak tampil, tanpa banner karangan.
        setClaim(null);
        return;
      }

      const found = data as First100Claim;

      // Masa Premium promo sudah lewat: jangan tampilkan lagi
      // seolah-olah masih aktif sampai tanggal lampau.
      if (
        !found.premium_until ||
        new Date(found.premium_until).getTime() <= Date.now()
      ) {
        setClaim(null);
        return;
      }

      try {
        if (window.localStorage.getItem(dismissKey(found))) {
          setClaim(null);
          return;
        }
      } catch {
        // localStorage tidak tersedia: banner tetap tampil.
      }

      setClaim(found);
    } catch (error) {
      console.error(
        "Gagal memuat pemberitahuan promo 100 pendaftar pertama:",
        error,
      );
      setClaim(null);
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

  if (!claim) return null;

  const until = formatDate(claim.premium_until);

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(dismissKey(claim), "1");
    } catch {
      // Abaikan: banner tetap ditutup untuk sesi ini.
    }
    setClaim(null);
  };

  return (
    <div
      role="status"
      data-gradeup-top-banner="other"
      className="relative flex items-center justify-center gap-2 bg-emerald-600 px-10 py-2.5 text-center text-sm font-semibold text-white shadow-sm dark:bg-emerald-700"
    >
      <Gift className="h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0">
        Selamat! Kamu termasuk 100 pendaftar pertama — Premium gratis
        1 bulan sudah aktif{until ? ` sampai ${until}` : ""}. Selamat
        belajar!
      </p>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Tutup pemberitahuan promo"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-white/90 transition-colors hover:bg-white/15 hover:text-white"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
