import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BadgeCheck, ShieldAlert } from "lucide-react";

import { supabase } from "@/lib/supabase";

/**
 * Halaman verifikasi sertifikat publik (tujuan QR di sertifikat).
 * Hanya menampilkan sah/tidak + nama + kursus + tanggal dari RPC
 * verify_certificate; tanpa data pribadi lain.
 */
interface VerifyResult {
  valid: boolean;
  isSample?: boolean;
  sampleLabel?: string | null;
  note?: string | null;
  studentName?: string;
  courseTitle?: string;
  categoryName?: string | null;
  completedAt?: string | null;
  number?: string;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function CertificateVerifyPage() {
  const { nomor } = useParams<{ nomor: string }>();
  const [state, setState] = useState<
    "loading" | "valid" | "invalid" | "error"
  >("loading");
  const [result, setResult] = useState<VerifyResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("verify_certificate", {
          p_number: (nomor ?? "").trim().toUpperCase(),
        });
        if (cancelled) return;
        if (error) throw error;
        const row = (data ?? {}) as Record<string, unknown>;
        if (row.valid === true) {
          setResult({
            valid: true,
            isSample: row.is_sample === true,
            sampleLabel:
              typeof row.sample_label === "string" ? row.sample_label : null,
            note: typeof row.note === "string" ? row.note : null,
            studentName: String(row.student_name ?? "Siswa GradeUp"),
            courseTitle: String(row.course_title ?? "Kursus GradeUp"),
            categoryName:
              typeof row.category_name === "string" ? row.category_name : null,
            completedAt:
              typeof row.completed_at === "string" ? row.completed_at : null,
            number: String(row.number ?? nomor ?? ""),
          });
          setState("valid");
        } else {
          setState("invalid");
        }
      } catch (err) {
        console.error("Gagal memverifikasi sertifikat:", err);
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nomor]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-amber-50 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl ring-1 ring-emerald-900/10">
        <div className="flex items-center justify-center gap-2.5">
          {/* Logo asli pilihan user, tidak digambar ulang. */}
          <img
            src="/icons/logo-asli-v1.png"
            alt="Logo GradeUp"
            className="h-11 w-11 rounded-xl object-cover"
          />
          <span className="text-2xl font-extrabold tracking-tight text-emerald-900">
            Grade<span className="text-emerald-600">Up</span>
          </span>
        </div>
        <h1 className="mt-6 text-lg font-bold text-slate-900">
          Verifikasi Sertifikat
        </h1>
        <p className="mt-1 text-sm font-semibold text-slate-500">
          Nomor: {(nomor ?? "-").toUpperCase()}
        </p>

        {state === "loading" && (
          <p className="mt-8 text-sm text-slate-500">
            Memeriksa keaslian sertifikat...
          </p>
        )}

        {state === "valid" && result && (
          <div className="mt-8">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 ring-2 ring-emerald-300">
              <BadgeCheck className="h-8 w-8" />
            </span>
            <p className="mt-4 text-xl font-extrabold text-emerald-800">
              {result.isSample
                ? (result.sampleLabel ??
                  "Sertifikat Contoh Resmi GradeUp")
                : "Sertifikat Sah"}
            </p>
            {result.isSample && (
              <>
                <span className="mt-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-800 ring-1 ring-amber-300">
                  Contoh Resmi
                </span>
                <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
                  {result.note ??
                    "Ini adalah contoh tampilan sertifikat resmi GradeUp, bukan sertifikat milik siswa nyata."}
                </p>
              </>
            )}
            <dl className="mt-6 space-y-3 text-left text-sm">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Diberikan kepada
                </dt>
                <dd className="font-bold text-slate-900">{result.studentName}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Kursus
                </dt>
                <dd className="font-bold text-slate-900">
                  {result.courseTitle}
                  {result.categoryName ? ` — ${result.categoryName}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {result.isSample ? "Tanggal contoh" : "Tanggal selesai"}
                </dt>
                <dd className="font-bold text-slate-900">
                  {formatDate(result.completedAt)}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {state === "invalid" && (
          <div className="mt-8">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-600 ring-2 ring-red-300">
              <ShieldAlert className="h-8 w-8" />
            </span>
            <p className="mt-4 text-xl font-extrabold text-red-700">
              Sertifikat Tidak Ditemukan
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              Nomor sertifikat ini tidak tercatat sebagai sertifikat sah
              GradeUp. Periksa kembali nomornya, atau hubungi kami bila kamu
              merasa ini keliru.
            </p>
          </div>
        )}

        {state === "error" && (
          <p className="mt-8 text-sm leading-relaxed text-slate-500">
            Verifikasi belum dapat dilakukan saat ini. Coba lagi beberapa saat
            lagi.
          </p>
        )}

        <Link
          to="/"
          className="mt-8 inline-block rounded-full bg-emerald-700 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
        >
          Ke Beranda GradeUp
        </Link>
      </div>
    </div>
  );
}
