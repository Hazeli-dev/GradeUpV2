import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Gift, Loader2, XCircle } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { pesanErrorSiswa } from "@/lib/pesan-error";

/**
 * Tukar kode bonus Premium (mis. bonus pembeli buku di Lynk.id).
 *
 * Berbeda dari kode promo diskon pada checkout Duitku: kode bonus
 * ditukar langsung lewat RPC `redeem_premium_bonus_code`, tanpa
 * pembayaran, dan Premium aktif/bertambah seketika di server.
 * Semua validasi (aktif, masa berlaku, kuota, batas per akun)
 * dilakukan server; komponen ini hanya menampilkan hasilnya.
 *
 * Ringan untuk HP RAM kecil: tanpa dependensi tambahan, satu
 * permintaan RPC saat tombol ditekan, tanpa polling.
 */

interface RedeemResult {
  success?: boolean;
  reason?: string;
  message?: string;
  code?: string;
  premium_days?: number;
  premium_until?: string;
}

const formatTanggal = (value: string) =>
  new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export function BonusCodeRedeem({
  className = "",
  loginRedirect = "/pricing",
}: {
  className?: string;
  /** Tujuan kembali setelah login (halaman tempat kolom ini tampil). */
  loginRedirect?: string;
}) {
  const inputId = useId();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
  const [result, setResult] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleRedeem = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const normalized = code.trim().toUpperCase();

    if (!normalized) {
      setResult({
        type: "error",
        text: "Masukkan kode bonus terlebih dahulu.",
      });
      return;
    }

    if (loading) return;

    setLoading(true);
    setResult(null);
    setNeedLogin(false);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.user) {
        setNeedLogin(true);
        setResult({
          type: "error",
          text: "Silakan login terlebih dahulu, lalu tukarkan kode bonus pada akun yang akan menerima Premium.",
        });
        return;
      }

      const { data, error } = await supabase.rpc(
        "redeem_premium_bonus_code",
        { p_code: normalized }
      );

      if (error) {
        // RPC belum terpasang di database (migrasi belum diterapkan)
        // atau gangguan jaringan: pesan jujur, jangan tampilkan
        // pesan mentah dari server ke siswa.
        const belumTersedia =
          error.code === "PGRST202" ||
          /function|schema cache/i.test(error.message || "");

        setResult({
          type: "error",
          text: belumTersedia
            ? "Fitur tukar kode bonus belum tersedia. Silakan coba lagi nanti atau hubungi admin GradeUp."
            : "Kode bonus belum dapat ditukar. Periksa koneksi internet Anda, lalu coba lagi.",
        });
        return;
      }

      const redeem = (data || {}) as RedeemResult;

      if (redeem.success) {
        const hari =
          typeof redeem.premium_days === "number"
            ? redeem.premium_days
            : null;
        const sampai = redeem.premium_until
          ? formatTanggal(redeem.premium_until)
          : null;

        setResult({
          type: "success",
          text: sampai
            ? `Berhasil! Premium Anda bertambah${hari ? ` ${hari} hari` : ""} dan aktif sampai ${sampai}. Selamat belajar!`
            : pesanErrorSiswa(
                redeem.message,
                "Berhasil! Premium Anda sudah aktif. Selamat belajar!"
              ),
        });
        setCode("");
      } else {
        if (redeem.reason === "not_logged_in") {
          setNeedLogin(true);
        }

        setResult({
          type: "error",
          text:
            pesanErrorSiswa(
              redeem.message,
              "Kode bonus tidak dapat ditukar. Periksa kembali kodenya, lalu coba lagi."
            ),
        });
      }
    } catch {
      setResult({
        type: "error",
        text: "Kode bonus belum dapat ditukar. Periksa koneksi internet Anda, lalu coba lagi.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-800/70 dark:bg-emerald-950/40 ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
          <Gift className="h-5 w-5" />
        </span>

        <div className="min-w-0">
          <p className="text-sm font-bold text-emerald-950 dark:text-emerald-50">
            Punya kode bonus Premium?
          </p>
          <p className="mt-0.5 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80">
            Tukarkan kode bonus dari pembelian buku di sini. Premium
            aktif langsung tanpa pembayaran. Kolom ini khusus kode
            bonus, bukan kode promo diskon.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleRedeem}
        className="mt-3 flex flex-col gap-2 sm:flex-row"
      >
        <label className="sr-only" htmlFor={inputId}>
          Kode bonus Premium
        </label>
        <input
          id={inputId}
          type="text"
          value={code}
          onChange={(event) => {
            setCode(
              event.target.value.toUpperCase().replace(/\s/g, "")
            );
            setResult(null);
            setNeedLogin(false);
          }}
          placeholder="Masukkan kode bonus"
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={loading}
          className="h-11 min-w-0 flex-1 rounded-lg border border-emerald-300 bg-white px-3 text-sm font-semibold uppercase tracking-wide text-slate-900 outline-none transition-colors placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-700 dark:bg-slate-900 dark:text-white"
        />

        <button
          type="submit"
          disabled={loading || !code.trim()}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Menukar...
            </>
          ) : (
            "Tukar Kode"
          )}
        </button>
      </form>

      {result && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${
            result.type === "success"
              ? "border-emerald-300 bg-white/80 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-200"
          }`}
        >
          {result.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}

          <span>
            {result.text}
            {result.type === "success" && (
              <>
                {" "}
                Bila status Premium belum berubah di halaman ini,
                muat ulang halaman.
              </>
            )}
            {needLogin && (
              <>
                {" "}
                <Link
                  to={`/login?redirect=${encodeURIComponent(loginRedirect)}`}
                  className="font-bold underline underline-offset-2"
                >
                  Login sekarang
                </Link>
              </>
            )}
          </span>
        </div>
      )}
    </div>
  );
}
