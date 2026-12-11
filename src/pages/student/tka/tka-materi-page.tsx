// Halaman materi TKA — /dashboard/tka/materi/:paket/:topik
// Struktur mengikuti OneDumind: Pendahuluan, Materi Inti
// (pengertian + cara + contoh), "Mengapa penting?", Ringkasan.
// Tombol: kembali ke portal, ke latihan terkait, dan ke materi
// berikutnya. Materi sama untuk ketiga paket (topik identik).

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
import {
  getNextTkaTopic,
  getTkaTopic,
  tkaLatihanPath,
  type TkaPaket,
} from "@/data/tka/topics";

function parsePaket(value: string | undefined): TkaPaket | null {
  if (value === "1" || value === "2" || value === "3") return Number(value) as TkaPaket;
  return null;
}

export default function TkaMateriPage() {
  const { paket: paketParam, topik: slug } = useParams();
  const paket = parsePaket(paketParam);
  const topic = slug ? getTkaTopic(slug) : undefined;

  if (!paket || !topic) {
    return <Navigate to="/dashboard/tka" replace />;
  }

  const next = getNextTkaTopic(topic.slug);
  const { materi } = topic;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
        <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
          <Link to="/dashboard/tka">
            <ArrowLeft className="h-4 w-4" /> Portal TKA
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="font-semibold">Paket {paket}</span>
        <span className="text-muted-foreground">/</span>
        <span className="text-muted-foreground">Topik {topic.nomor} dari 23</span>
      </nav>

      <header className="card-premium rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-6 dark:from-emerald-950/60 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{topic.kelompok}</Badge>
          <Badge variant="secondary">Matematika Kelas 6 · Paket {paket}</Badge>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          {topic.nomor}. {topic.judul}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {topic.deskripsi}
        </p>
      </header>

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

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild className="flex-1 gap-2">
          <Link to={tkaLatihanPath(paket, topic.slug)}>
            <PenLine className="h-4 w-4" /> Kerjakan Latihan (10 soal)
          </Link>
        </Button>
        {next ? (
          <Button asChild variant="outline" className="flex-1 gap-2">
            <Link to={`/dashboard/tka/materi/${paket}/${next.slug}`}>
              Materi Berikutnya: {next.judul} <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline" className="flex-1 gap-2">
            <Link to="/dashboard/tka">
              Kembali ke Portal TKA <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
