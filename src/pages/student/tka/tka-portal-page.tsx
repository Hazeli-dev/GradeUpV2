// ============================================================
// Portal Persiapan TKA — /dashboard/tka
// Menu TKA berdiri sendiri (bukan filter di daftar ujian biasa):
// 3 jalur (Materi, Latihan, Tryout) × 3 paket × 23 topik,
// mengikuti pola OneDumind. Paket dipilih lewat tab; topik
// dikelompokkan Bilangan / Geometri, Pengukuran & Satuan / Data.
// ============================================================

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  PenLine,
  Trophy,
  GraduationCap,
  ChevronRight,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  TKA_PAKETS,
  TKA_TOPICS,
  TKA_TRYOUT_NAMES,
  tkaLatihanPath,
  tkaMateriPath,
  tkaTryoutDetailPath,
  tkaTryoutListPath,
  type TkaPaket,
  type TkaTopicGroup,
} from "@/data/tka/topics";
import { getTkaLatihan } from "@/data/tka/latihan-contoh";

const GROUP_ORDER: TkaTopicGroup[] = [
  "Bilangan",
  "Geometri, Pengukuran & Satuan",
  "Data",
];

const GROUP_BADGE: Record<TkaTopicGroup, string> = {
  Bilangan:
    "border-teal-200/80 bg-teal-50 text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200",
  "Geometri, Pengukuran & Satuan":
    "border-emerald-200/80 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200",
  Data:
    "border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200",
};

export default function TkaPortalPage() {
  const [paket, setPaket] = useState<TkaPaket>(1);
  const [query, setQuery] = useState("");

  const topics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TKA_TOPICS;
    return TKA_TOPICS.filter(
      (t) =>
        t.judul.toLowerCase().includes(q) ||
        t.deskripsi.toLowerCase().includes(q) ||
        t.kelompok.toLowerCase().includes(q)
    );
  }, [query]);

  const groups = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        items: topics.filter((t) => t.kelompok === group),
      })).filter((g) => g.items.length > 0),
    [topics]
  );

  return (
    <div className="space-y-6">
      {/* Hero portal — gaya B: cerah, mint/krem, hijau tua. */}
      <div className="card-premium relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-6 dark:from-emerald-950/60 dark:via-slate-900 dark:to-slate-900 sm:p-8">
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-emerald-300">
              <GraduationCap className="h-4 w-4" />
              Persiapan TKA · Matematika SD/MI Kelas 6 · Fase C
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Portal Persiapan TKA Matematika
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Belajar bertahap seperti OneDumind: baca materinya, kerjakan 10 soal
              latihannya, lalu uji dirimu lewat tryout. Ada 23 topik, 3 paket soal,
              dan 8 tryout di setiap paket.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant="secondary">23 topik</Badge>
              <Badge variant="secondary">3 paket</Badge>
              <Badge variant="secondary">69 set latihan</Badge>
              <Badge variant="secondary">24 tryout</Badge>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-2 text-center sm:w-64">
            {[
              { icon: BookOpen, label: "Materi", value: "23 × 3" },
              { icon: PenLine, label: "Latihan", value: "69 kuis" },
              { icon: Trophy, label: "Tryout", value: "24 kali" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border bg-white/80 p-3 dark:bg-slate-900/80">
                <s.icon className="mx-auto h-5 w-5 text-teal-600 dark:text-emerald-400" />
                <p className="mt-1 text-sm font-extrabold">{s.value}</p>
                <p className="text-[11px] font-semibold text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Pilih paket */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2" role="tablist" aria-label="Pilih paket TKA">
          {TKA_PAKETS.map((p) => (
            <Button
              key={p}
              role="tab"
              aria-selected={paket === p}
              variant={paket === p ? "default" : "outline"}
              onClick={() => setPaket(p)}
              className="flex-1 sm:flex-none"
            >
              Paket {p}
            </Button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari topik, misal pecahan…"
            aria-label="Cari topik TKA"
            className="pl-9"
          />
        </div>
      </div>

      {/* Tiga jalur */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="card-premium">
          <CardHeader className="pb-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white dark:bg-emerald-500 dark:text-slate-950">
              <BookOpen className="h-5 w-5" />
            </div>
            <CardTitle className="pt-2 text-lg">1 · Materi</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Ringkasan konsep, cara pengerjaan, contoh soal, dan ringkasan —
            bukan video. Pilih satu topik di bawah untuk mulai membaca.
          </CardContent>
        </Card>
        <Card className="card-premium">
          <CardHeader className="pb-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950">
              <PenLine className="h-5 w-5" />
            </div>
            <CardTitle className="pt-2 text-lg">2 · Latihan</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            10 soal per topik dalam satu halaman, tanpa timer. Ada pembahasan
            langsung setiap soal dan laporan skor di akhir.
          </CardContent>
        </Card>
        <Card className="card-premium">
          <CardHeader className="pb-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-white dark:bg-amber-400 dark:text-slate-950">
              <Trophy className="h-5 w-5" />
            </div>
            <CardTitle className="pt-2 text-lg">3 · Tryout</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            8 tryout per paket (ANCHOR sampai HARAPAN). Isi Data Diri dulu,
            lalu kerjakan seperti tryout GradeUp biasa — hasilnya tersimpan.
          </CardContent>
        </Card>
      </div>

      {/* Daftar 23 topik per kelompok */}
      {groups.length === 0 && (
        <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Tidak ada topik yang cocok dengan “{query}”. Coba kata kunci lain.
        </p>
      )}
      {groups.map(({ group, items }) => (
        <section key={group} aria-label={`Topik ${group}`}>
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-lg font-extrabold tracking-tight">{group}</h2>
            <Badge variant="outline">{items.length} topik</Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((topic) => {
              const latihanTersedia = getTkaLatihan(paket, topic.slug) !== null;
              return (
                <Card key={topic.slug} className="card-premium flex flex-col">
                  <CardContent className="flex flex-1 flex-col gap-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-700 text-sm font-extrabold text-white dark:bg-emerald-500 dark:text-slate-950">
                        {topic.nomor}
                      </span>
                      <Badge variant="outline" className={cn(GROUP_BADGE[topic.kelompok])}>
                        {topic.kelompok}
                      </Badge>
                    </div>
                    <div>
                      <h3 className="font-extrabold leading-snug">{topic.judul}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {topic.deskripsi}
                      </p>
                    </div>
                    <div className="mt-auto flex flex-col gap-2 pt-1">
                      <Button asChild size="sm" className="w-full justify-between">
                        <Link to={tkaMateriPath(paket, topic.slug)}>
                          Pelajari Materi <ChevronRight className="h-4 w-4" />
                        </Link>
                      </Button>
                      <Button asChild size="sm" variant="outline" className="w-full justify-between">
                        <Link to={tkaLatihanPath(paket, topic.slug)}>
                          Latihan · 10 soal {latihanTersedia ? "" : "· segera hadir"}
                          <ChevronRight className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ))}

      {/* Tryout per paket */}
      <section aria-label={`Tryout Paket ${paket}`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-extrabold tracking-tight">
            Tryout Paket {paket}
          </h2>
          <Badge variant="secondary">8 tryout</Badge>
          <Button asChild variant="link" size="sm" className="ml-auto gap-1">
            <Link to={tkaTryoutListPath(paket)}>
              Lihat semua tryout <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TKA_TRYOUT_NAMES.map((name, i) => (
            <Link
              key={name}
              to={tkaTryoutDetailPath(paket, name)}
              className="card-premium group flex items-center gap-3 rounded-2xl border p-4 transition-shadow hover:shadow-md"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-extrabold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-extrabold group-hover:text-teal-700 dark:group-hover:text-emerald-300">
                  {name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  Tryout TKA · Paket {paket}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
