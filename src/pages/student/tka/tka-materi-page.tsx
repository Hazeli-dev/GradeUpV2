// Halaman materi TKA — /dashboard/tka/materi/:mapel/:topik
// Struktur mengikuti OneDumind: Pendahuluan, Materi Inti
// (pengertian + cara + contoh), "Mengapa penting?", Ringkasan.
// Tombol: kembali ke portal, ke latihan terkait, dan ke materi
// berikutnya (di dalam mapel yang sama). Topik Bahasa Indonesia
// yang materinya belum diisi tim lain menampilkan status
// "sedang disiapkan", bukan halaman kosong.

import { Link, Navigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Lightbulb,
  PenLine,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/states";
import {
  getNextTkaTopic,
  getTkaTopic,
  getTkaTopics,
  getTkaSubject,
  parseTkaSubject,
  tkaLatihanPath,
  tkaMateriPath,
  tkaPortalPath,
} from "@/data/tka/topics";

export default function TkaMateriPage() {
  const { mapel: mapelParam, topik: slug } = useParams();
  const mapel = parseTkaSubject(mapelParam);
  const topic = mapel && slug ? getTkaTopic(mapel, slug) : undefined;

  if (!mapel || !topic) {
    return <Navigate to="/dashboard/tka" replace />;
  }

  const subject = getTkaSubject(mapel);
  const jumlahTopik = getTkaTopics(mapel).length;
  const next = getNextTkaTopic(mapel, topic.slug);
  const materi = topic.materi;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
        <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
          <Link to={tkaPortalPath(mapel)}>
            <ArrowLeft className="h-4 w-4" /> Portal TKA · {subject.label}
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="text-muted-foreground">Topik {topic.nomor} dari {jumlahTopik}</span>
      </nav>

      <header className="card-premium rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-6 dark:from-emerald-950/60 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{topic.kelompok}</Badge>
          <Badge variant="muted">{subject.labelLengkap}</Badge>
          {topic.segeraHadir && <Badge variant="muted">Segera hadir</Badge>}
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          {topic.nomor}. {topic.judul}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {topic.deskripsi}
        </p>
      </header>

      {!materi ? (
        <EmptyState
          title="Materi ini sedang disiapkan"
          description={`Materi ${topic.judul} (${subject.label}) sedang disiapkan tim Riset & Materi. Sambil menunggu, kamu bisa menjelajahi topik ${subject.label} lainnya dari portal TKA.`}
          action={
            <Button asChild className="gap-2">
              <Link to={tkaPortalPath(mapel)}>
                <BookOpen className="h-4 w-4" /> Kembali ke Portal TKA
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <Card className="card-premium">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <BookOpen className="h-5 w-5 text-teal-600 dark:text-emerald-400" />
                Pendahuluan
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed sm:text-base">{materi.pendahuluan}</p>
            </CardContent>
          </Card>

          <Card className="card-premium">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Materi Inti</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-3">
                {materi.inti.map((poin, i) => (
                  <li key={i} className="flex gap-3 text-sm leading-relaxed sm:text-base">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{poin}</span>
                  </li>
                ))}
              </ul>

              <div className="rounded-2xl border border-amber-500/40 bg-amber-50/80 p-4 dark:bg-amber-950/30">
                <p className="flex items-center gap-2 font-bold">
                  <Lightbulb className="h-4 w-4 shrink-0" />
                  Contoh Soal
                </p>
                <p className="mt-2 text-sm font-semibold leading-relaxed sm:text-base">
                  {materi.contoh.soal}
                </p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
                  {materi.contoh.langkah.map((langkah, i) => (
                    <li key={i}>{langkah}</li>
                  ))}
                </ol>
                <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-sm font-bold text-teal-800 dark:bg-slate-900 dark:text-emerald-200">
                  Jawaban: {materi.contoh.jawaban}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="card-premium">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Mengapa Penting?</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed sm:text-base">{materi.mengapaPenting}</p>
            </CardContent>
          </Card>

          <Card className="card-premium">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Ringkasan</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {materi.ringkasan.map((butir, i) => (
                  <li key={i} className="flex gap-3 text-sm leading-relaxed sm:text-base">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-extrabold text-white dark:bg-emerald-500 dark:text-slate-950">
                      {i + 1}
                    </span>
                    <span>{butir}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild className="flex-1 gap-2">
          <Link to={tkaLatihanPath(mapel, topic.slug)}>
            <PenLine className="h-4 w-4" /> Kerjakan Latihan (3 level · 15 soal)
          </Link>
        </Button>
        {next ? (
          <Button asChild variant="outline" className="flex-1 gap-2">
            <Link to={tkaMateriPath(mapel, next.slug)}>
              Materi Berikutnya: {next.judul} <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline" className="flex-1 gap-2">
            <Link to={tkaPortalPath(mapel)}>
              Kembali ke Portal TKA <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
