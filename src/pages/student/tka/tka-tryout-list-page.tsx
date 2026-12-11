// Halaman daftar tryout TKA — /dashboard/tka/tryout/:paket
// 8 tryout per paket (ANCHOR, BERLIAN, CERDAS, DELTA, ELANG,
// FOKUS, GARUDA, HARAPAN). Tryout adalah `exam_packages` biasa
// (category "TKA Matematika", grade 6, judul "Tryout TKA {NAMA}
// — Paket {n}") sehingga hasilnya tersimpan seperti tryout
// GradeUp yang sudah ada (tabel `exam_attempts`). Selama paket
// belum di-seed admin, kartunya tampil sebagai "segera hadir".

import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, Clock3, ListChecks, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { supabase } from "@/lib/supabase";
import {
  TKA_CATEGORY,
  TKA_TRYOUT_NAMES,
  tkaTryoutDetailPath,
  tkaTryoutTitle,
  type TkaPaket,
} from "@/data/tka/topics";

export interface TkaTryoutPackage {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  questionCount: number;
  name: string;
  paket: TkaPaket | null;
}

export function parseTkaTryoutTitle(title: string): { name: string; paket: TkaPaket | null } {
  const match = title.match(/^Tryout TKA\s+(.+?)\s*[—-]\s*Paket\s+([123])\s*$/i);
  if (!match) return { name: title, paket: null };
  return { name: match[1].trim().toUpperCase(), paket: Number(match[2]) as TkaPaket };
}

/** Mengambil semua paket tryout TKA yang sudah terbit. */
export async function fetchTkaTryouts(): Promise<TkaTryoutPackage[]> {
  const { data, error } = await supabase
    .from("exam_packages")
    .select("id, title, description, duration, duration_minutes, question_count, total_questions")
    .eq("category", TKA_CATEGORY)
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

function parsePaket(value: string | undefined): TkaPaket | null {
  if (value === "1" || value === "2" || value === "3") return Number(value) as TkaPaket;
  return null;
}

export default function TkaTryoutListPage() {
  const { paket: paketParam } = useParams();
  const paket = parsePaket(paketParam);
  const [packages, setPackages] = useState<TkaTryoutPackage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchTkaTryouts()
      .then((rows) => {
        if (active) setPackages(rows);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Gagal memuat tryout.");
      });
    return () => {
      active = false;
    };
  }, []);

  if (!paket) return <Navigate to="/dashboard/tka" replace />;

  const byName = new Map((packages ?? []).filter((p) => p.paket === paket).map((p) => [p.name, p]));

  return (
    <div className="space-y-5">
      <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
        <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
          <Link to="/dashboard/tka">
            <ArrowLeft className="h-4 w-4" /> Portal TKA
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-semibold">Tryout Paket {paket}</span>
      </nav>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Tryout · Matematika Kelas 6</Badge>
          <Badge variant="secondary">8 tryout · Paket {paket}</Badge>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Tryout TKA — Paket {paket}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Pilih satu tryout. Sebelum mulai, kamu diminta mengisi Data Diri (nama,
          sekolah, kelas, dan nomor presensi) — sama seperti tryout di OneDumind.
          Hasil tryout tersimpan di Hasil Belajar seperti tryout GradeUp lainnya.
        </p>
      </header>

      <div className="flex gap-2" role="tablist" aria-label="Pilih paket tryout">
        {([1, 2, 3] as TkaPaket[]).map((p) => (
          <Button key={p} asChild variant={paket === p ? "default" : "outline"}>
            <Link to={`/dashboard/tka/tryout/${p}`} role="tab" aria-selected={paket === p}>
              Paket {p}
            </Link>
          </Button>
        ))}
      </div>

      {error && <ErrorState message={error} onRetry={() => window.location.reload()} />}
      {!error && packages === null && <PageSkeleton />}
      {!error && packages !== null && (
        <div className="grid gap-4 sm:grid-cols-2">
          {TKA_TRYOUT_NAMES.map((name, i) => {
            const pkg = byName.get(name);
            return (
              <Card key={name} className="card-premium">
                <CardContent className="flex flex-col gap-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white dark:from-amber-400 dark:to-orange-400 dark:text-slate-950">
                      <Trophy className="h-5 w-5" />
                    </span>
                    <Badge variant={pkg ? "default" : "secondary"}>
                      {pkg ? "Tersedia" : "Segera hadir"}
                    </Badge>
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold">
                      {tkaTryoutTitle(name, paket)}
                    </h2>
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <ListChecks className="h-3.5 w-3.5" />
                        {pkg ? `${pkg.questionCount} soal` : "Jumlah soal menyusul"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5" />
                        {pkg && pkg.durationMinutes > 0 ? `${pkg.durationMinutes} menit` : "Durasi menyusul"}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tryout ke-{i + 1} dari 8 di Paket {paket} · Matematika SD/MI Kelas 6
                    </p>
                  </div>
                  <Button asChild className="mt-auto w-full justify-between" disabled={!pkg}>
                    <Link to={tkaTryoutDetailPath(paket, name)}>
                      {pkg ? "Isi Data Diri & Mulai" : "Belum tersedia"}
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
          title="Tryout Paket ini sedang disiapkan"
          description="Kedelapan tryout Paket ini belum diterbitkan admin. Materi dan latihannya sudah bisa dikerjakan dari portal TKA sambil menunggu."
          action={
            <Button asChild variant="outline">
              <Link to="/dashboard/tka">Kembali ke Portal TKA</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
