// Halaman daftar tryout TKA — /dashboard/tka/tryout/:mapel
// 8 tryout per mata pelajaran (ANCHOR, BERLIAN, CERDAS, DELTA,
// ELANG, FOKUS, GARUDA, HARAPAN). Tryout adalah `exam_packages`
// biasa (category "TKA Matematika" / "TKA Bahasa Indonesia",
// grade 6) sehingga hasilnya tersimpan seperti tryout GradeUp
// yang sudah ada (tabel `exam_attempts`). Judul internal di
// database tidak ditampilkan; kartu hanya memakai nama tryout.
// Standar tiap tryout: 30 soal, 75 menit — 10 PG +
// 10 Benar/Salah + 10 Jawaban Ganda untuk kedua mata pelajaran. Tryout yang
// jumlah soal/durasinya belum sesuai ditandai "Perlu
// penyesuaian" supaya admin memperbaikinya. Selama tryout
// belum terbit, kartunya tampil sebagai "segera hadir".

import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, Clock3, ListChecks, Trophy, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { supabase } from "@/lib/supabase";
import { TkaAksesBadge } from "@/components/student/tka/tka-akses-badge";
import { TKA_TRYOUT_GRATIS, tkaTryoutGratis } from "@/data/tka/akses";
import {
  TKA_JUMLAH_TRYOUT,
  TKA_TRYOUT_NAMES,
  getTkaSubject,
  parseTkaJenjang,
  parseTkaSubject,
  tkaMapelTersedia,
  tkaPortalPath,
  tkaTryoutDetailPath,
  tkaTryoutKomposisiRincian,
  tkaTryoutTitle,
  validasiTryoutPackage,
  type TkaJenjang,
  type TkaSubject,
} from "@/data/tka/topics";

export interface TkaTryoutPackage {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  questionCount: number;
  /** Nama tryout saja (ANCHOR, BERLIAN, dst.). */
  name: string;
  /** Flag Premium di database (ANCHOR gratis: false). */
  premium: boolean;
}

/**
 * Mengambil nama tryout dari judul internal di database.
 * Parser menerima judul kanonis maupun judul lama selama masa
 * transisi pembersihan penamaan: nama dicari di antara segmen
 * judul yang dipisah "—"/"-"/spasi, lalu dicocokkan ke delapan
 * nama tryout yang dikenal portal.
 */
export function parseTkaTryoutTitle(title: string): { name: string } {
  const kata = title
    .split(/[—\-\s]+/)
    .map((bagian) => bagian.trim().toUpperCase())
    .filter((bagian) => bagian !== "");
  const nama = (TKA_TRYOUT_NAMES as readonly string[]).find((n) =>
    kata.includes(n)
  );
  if (nama) return { name: nama };
  const tanpaAwalan = title.replace(/^Tryout TKA\s+/i, "").trim();
  return { name: tanpaAwalan.toUpperCase() };
}

/** Mengambil semua tryout TKA satu mata pelajaran yang sudah terbit.
 * Catatan tahap 3: baris hanya kembali bila RLS `exam_packages`
 * mengizinkan akun membacanya. Paket TKA berkelas 6, sedangkan
 * portal dibuka semua siswa — migrasi
 * 20261211100000_tka_tryout_lintas_kelas mengecualikan kategori
 * TKA dari gerbang kelas (RLS + start_exam_secure), gerbang
 * Premium tetap berlaku. Tanpa migrasi itu siswa bukan kelas 6
 * menerima 0 baris walau tryout sudah terbit. */
export async function fetchTkaTryouts(
  jenjang: TkaJenjang,
  mapel: TkaSubject
): Promise<TkaTryoutPackage[]> {
  const subject = getTkaSubject(jenjang, mapel);
  const { data, error } = await supabase
    .from("exam_packages")
    .select("id, title, description, duration, duration_minutes, question_count, total_questions, premium")
    .eq("category", subject.category)
    .eq("type", "Tryout")
    .eq("grade", subject.grade)
    .eq("is_active", true)
    .eq("is_published", true)
    .eq("status", "Published")
    .order("title", { ascending: true });
  if (error) throw error;
  return (data ?? [])
    .filter((row) => String(row.title ?? "").toLowerCase().startsWith("tryout tka"))
    .map((row) => {
      const parsed = parseTkaTryoutTitle(String(row.title));
      return {
        id: String(row.id),
        title: String(row.title),
        description: (row.description as string | null) ?? null,
        durationMinutes: Number(row.duration_minutes ?? row.duration ?? 0) || 0,
        questionCount: Number(row.question_count ?? row.total_questions ?? 0) || 0,
        name: parsed.name,
        premium: Boolean(row.premium),
      };
    });
}

export default function TkaTryoutListPage() {
  const { jenjang: jenjangParam, mapel: mapelParam } = useParams();
  const jenjang = parseTkaJenjang(jenjangParam);
  const mapel = parseTkaSubject(mapelParam);
  const [packages, setPackages] = useState<TkaTryoutPackage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jenjang || !mapel) return;
    let active = true;
    fetchTkaTryouts(jenjang, mapel)
      .then((rows) => {
        if (active) setPackages(rows);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat tryout.");
      });
    return () => {
      active = false;
    };
  }, [jenjang, mapel]);

  if (!jenjang || !mapel || !tkaMapelTersedia(jenjang, mapel))
    return <Navigate to="/dashboard/tka" replace />;

  const subject = getTkaSubject(jenjang, mapel);

  // Kueri di atas sudah menyaring hanya tryout yang aktif +
  // terbit; di sini tinggal memetakan per nama (satu tryout
  // per nama — tidak ada duplikat antar kelompok soal).
  const byName = new Map((packages ?? []).map((p) => [p.name, p]));

  return (
    <div className="space-y-5">
      <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
        <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
          <Link to={tkaPortalPath(jenjang, mapel)}>
            <ArrowLeft className="h-4 w-4" /> Portal TKA · {subject.label}
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-semibold">Tryout</span>
      </nav>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="h-auto max-w-full whitespace-normal break-words text-left leading-snug">Tryout · {subject.labelLengkap}</Badge>
          <Badge variant="muted">
            {TKA_JUMLAH_TRYOUT} tryout · {subject.tryoutJumlahSoal} soal · {subject.tryoutDurasiMenit} menit
          </Badge>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Tryout TKA — {subject.label}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Pilih satu tryout. Setiap tryout berisi{" "}
          {tkaTryoutKomposisiRincian(jenjang, mapel)} dan waktu {subject.tryoutDurasiMenit}{" "}
          menit. Tryout {TKA_TRYOUT_GRATIS} gratis untuk semua siswa;
          tryout lainnya khusus Premium. Sebelum mulai, kamu diminta mengisi
          Data Diri (nama, sekolah,
          kelas, dan nomor presensi). Hasil
          tryout tersimpan di Hasil Belajar seperti tryout GradeUp lainnya.
        </p>
      </header>

      {error && <ErrorState message={error} onRetry={() => window.location.reload()} />}
      {!error && packages === null && <PageSkeleton />}
      {!error && packages !== null && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {TKA_TRYOUT_NAMES.map((name, i) => {
            const pkg = byName.get(name);
            const validasi = pkg ? validasiTryoutPackage(pkg, jenjang, mapel) : null;
            return (
              <Card key={name} className="card-premium flex h-full flex-col">
                <CardContent className="flex flex-1 flex-col gap-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white dark:from-amber-400 dark:to-orange-400 dark:text-slate-950">
                      <Trophy className="h-5 w-5" />
                    </span>
                    <span className="flex flex-col items-end gap-1.5">
                      <TkaAksesBadge gratis={tkaTryoutGratis(name)} />
                      <Badge variant={pkg ? (validasi?.ok ? "default" : "warning") : "muted"}>
                        {pkg ? (validasi?.ok ? "Tersedia" : "Perlu penyesuaian") : "Belum tersedia"}
                      </Badge>
                    </span>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold">
                      {tkaTryoutTitle(name)}
                    </h2>
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <ListChecks className="h-3.5 w-3.5" />
                        {pkg && pkg.questionCount > 0
                          ? `${pkg.questionCount} soal`
                          : `${subject.tryoutJumlahSoal} soal (target)`}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" />
                        {pkg && pkg.durationMinutes > 0
                          ? `${pkg.durationMinutes} menit`
                          : `${subject.tryoutDurasiMenit} menit (target)`}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tryout ke-{i + 1} dari {TKA_JUMLAH_TRYOUT} · {subject.labelLengkap}
                    </p>
                    {pkg && validasi && !validasi.ok && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-amber-500/40 bg-amber-50/80 p-2.5 text-xs leading-relaxed text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Tryout ini belum sesuai standar:{" "}
                          {validasi.issues.join("; ")}. Admin perlu
                          memperbaikinya sebelum tryout dibuka.
                        </span>
                      </p>
                    )}
                  </div>
                  <Button
                    asChild
                    className="mt-auto h-auto min-h-11 w-full max-w-full justify-between gap-2 whitespace-normal break-words py-2 text-left leading-snug"
                    disabled={!pkg || (validasi?.blokir ?? false)}
                  >
                    <Link to={tkaTryoutDetailPath(jenjang, mapel, name)}>
                      {pkg && validasi && !validasi.blokir
                        ? "Isi Data Diri & Mulai"
                        : pkg
                          ? "Belum sesuai standar"
                          : "Belum tersedia"}
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {!error && packages !== null && byName.size === 0 && (
        <EmptyState
          title="Tryout belum bisa ditampilkan"
          description="Kedelapan tryout belum tampil untuk akunmu. Materi dan latihannya tetap bisa dikerjakan dari portal TKA; bila tryout tetap tidak tampil, hubungi admin GradeUp."
          action={
            <Button asChild variant="outline">
              <Link to={tkaPortalPath(jenjang, mapel)}>Kembali ke Portal TKA</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
