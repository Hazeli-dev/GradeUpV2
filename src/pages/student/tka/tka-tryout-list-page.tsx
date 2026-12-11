// Halaman daftar tryout TKA — /dashboard/tka/tryout/:mapel
// 8 tryout (ANCHOR, BERLIAN, CERDAS, DELTA, ELANG, FOKUS,
// GARUDA, HARAPAN) — hanya Paket 1 yang ditampilkan; Paket 2/3
// tetap ada di database tetapi disembunyikan (revisi komposisi
// 2026-12-11). Tryout adalah `exam_packages` biasa (category
// "TKA Matematika", grade 6, judul "Tryout TKA {NAMA} — Paket 1")
// sehingga hasilnya tersimpan seperti tryout GradeUp yang sudah
// ada (tabel `exam_attempts`). Standar tiap tryout: 30 soal
// (10 PG + 10 Benar/Salah + 10 Jawaban Ganda), 75 menit —
// paket yang jumlah soal/durasinya belum sesuai ditandai
// "Perlu penyesuaian" supaya admin memperbaikinya. Selama
// paket belum di-seed admin, kartunya tampil sebagai
// "segera hadir".

import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, Clock3, ListChecks, Trophy, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { supabase } from "@/lib/supabase";
import {
  TKA_JUMLAH_TRYOUT,
  TKA_PAKET_AKTIF,
  TKA_TRYOUT_NAMES,
  TRYOUT_DURASI_MENIT,
  TRYOUT_JUMLAH_SOAL,
  getTkaSubject,
  parseTkaSubject,
  tkaPortalPath,
  tkaTryoutDetailPath,
  tkaTryoutTitle,
  validasiTryoutPackage,
  type TkaSubject,
} from "@/data/tka/topics";

export interface TkaTryoutPackage {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  questionCount: number;
  name: string;
  paket: number | null;
}

export function parseTkaTryoutTitle(title: string): { name: string; paket: number | null } {
  const match = title.match(/^Tryout TKA\s+(.+?)\s*[—-]\s*Paket\s+([123])\s*$/i);
  if (!match) return { name: title, paket: null };
  return { name: match[1].trim().toUpperCase(), paket: Number(match[2]) };
}

/** Mengambil semua paket tryout TKA satu mata pelajaran yang sudah terbit. */
export async function fetchTkaTryouts(mapel: TkaSubject): Promise<TkaTryoutPackage[]> {
  const subject = getTkaSubject(mapel);
  const { data, error } = await supabase
    .from("exam_packages")
    .select("id, title, description, duration, duration_minutes, question_count, total_questions")
    .eq("category", subject.category)
    .eq("grade", 6)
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
        paket: parsed.paket,
      };
    });
}

export default function TkaTryoutListPage() {
  const { mapel: mapelParam } = useParams();
  const mapel = parseTkaSubject(mapelParam);
  const [packages, setPackages] = useState<TkaTryoutPackage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mapel) return;
    let active = true;
    fetchTkaTryouts(mapel)
      .then((rows) => {
        if (active) setPackages(rows);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat tryout.");
      });
    return () => {
      active = false;
    };
  }, [mapel]);

  if (!mapel) return <Navigate to="/dashboard/tka" replace />;

  const subject = getTkaSubject(mapel);

  // Hanya Paket 1 yang ditampilkan — Paket 2/3 (bila sudah
  // di-seed) tetap tersimpan di database, tidak tampil di sini.
  const byName = new Map(
    (packages ?? [])
      .filter((p) => p.paket === TKA_PAKET_AKTIF)
      .map((p) => [p.name, p])
  );

  if (subject.segeraHadir) {
    return (
      <div className="space-y-5">
        <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
          <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
            <Link to={tkaPortalPath(mapel)}>
              <ArrowLeft className="h-4 w-4" /> Portal TKA · {subject.label}
            </Link>
          </Button>
        </nav>
        <EmptyState
          title="Tryout Bahasa Indonesia segera hadir"
          description="Tryout Bahasa Indonesia menyusul setelah materi dan soal latihannya selesai disiapkan tim Riset & Materi. Sambil menunggu, kamu bisa mengerjakan tryout Matematika dari portal TKA."
          action={
            <Button asChild variant="outline">
              <Link to="/dashboard/tka/matematika">Buka Tryout Matematika</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
        <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
          <Link to={tkaPortalPath(mapel)}>
            <ArrowLeft className="h-4 w-4" /> Portal TKA · {subject.label}
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-semibold">Tryout</span>
      </nav>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Tryout · {subject.labelLengkap}</Badge>
          <Badge variant="muted">
            {TKA_JUMLAH_TRYOUT} tryout · {TRYOUT_JUMLAH_SOAL} soal · {TRYOUT_DURASI_MENIT} menit
          </Badge>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Tryout TKA — {subject.label}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Pilih satu tryout. Setiap tryout berisi {TRYOUT_JUMLAH_SOAL} soal
          (10 Pilihan Ganda, 10 Benar/Salah, 10 Jawaban Ganda) dan waktu{" "}
          {TRYOUT_DURASI_MENIT} menit. Sebelum mulai, kamu diminta mengisi Data
          Diri (nama, sekolah, kelas, dan nomor presensi) — sama seperti
          tryout di OneDumind. Hasil tryout tersimpan di Hasil Belajar
          seperti tryout GradeUp lainnya.
        </p>
      </header>

      {error && <ErrorState message={error} onRetry={() => window.location.reload()} />}
      {!error && packages === null && <PageSkeleton />}
      {!error && packages !== null && (
        <div className="grid gap-4 sm:grid-cols-2">
          {TKA_TRYOUT_NAMES.map((name, i) => {
            const pkg = byName.get(name);
            const validasi = pkg ? validasiTryoutPackage(pkg) : null;
            return (
              <Card key={name} className="card-premium">
                <CardContent className="flex flex-col gap-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white dark:from-amber-400 dark:to-orange-400 dark:text-slate-950">
                      <Trophy className="h-5 w-5" />
                    </span>
                    <Badge variant={pkg ? (validasi?.ok ? "default" : "warning") : "muted"}>
                      {pkg ? (validasi?.ok ? "Tersedia" : "Perlu penyesuaian") : "Segera hadir"}
                    </Badge>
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
                          : `${TRYOUT_JUMLAH_SOAL} soal (target)`}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" />
                        {pkg && pkg.durationMinutes > 0
                          ? `${pkg.durationMinutes} menit`
                          : `${TRYOUT_DURASI_MENIT} menit (target)`}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tryout ke-{i + 1} dari {TKA_JUMLAH_TRYOUT} · {subject.labelLengkap}
                    </p>
                    {pkg && validasi && !validasi.ok && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-amber-500/40 bg-amber-50/80 p-2.5 text-xs leading-relaxed text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Paket ini belum sesuai standar tryout:{" "}
                          {validasi.issues.join("; ")}. Admin perlu
                          memperbaikinya sebelum tryout dibuka.
                        </span>
                      </p>
                    )}
                  </div>
                  <Button
                    asChild
                    className="mt-auto w-full justify-between"
                    disabled={!pkg || (validasi?.blokir ?? false)}
                  >
                    <Link to={tkaTryoutDetailPath(mapel, name)}>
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
          title="Tryout ini sedang disiapkan"
          description="Kedelapan tryout belum diterbitkan admin. Materi dan latihannya sudah bisa dikerjakan dari portal TKA sambil menunggu."
          action={
            <Button asChild variant="outline">
              <Link to={tkaPortalPath(mapel)}>Kembali ke Portal TKA</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
