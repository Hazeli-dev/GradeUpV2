// ============================================================
// Portal Persiapan TKA — /dashboard/tka dan /dashboard/tka/:mapel
// Menu TKA berdiri sendiri (bukan filter di daftar ujian biasa):
// 2 mata pelajaran (Matematika, Bahasa Indonesia) × 3 jalur
// (Materi, Latihan, Tryout). Navigasi: pilih mata pelajaran
// dulu, lalu topik, lalu level latihan (Mudah/Sedang/Sukar).
// Statistik portal dihitung dari data, bukan angka tetap:
// 35 topik (23 Matematika + 12 Bahasa Indonesia),
// 105 set latihan (35 × 3 level), 16 tryout (8 per mapel).
// Materi, latihan & tryout diambil dari database; materi
// Bahasa Indonesia dibaca dari pelajaran kursusnya (materi-db.ts).
// ============================================================

import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  BookOpen,
  PenLine,
  Trophy,
  GraduationCap,
  ChevronRight,
  Search,
  Calculator,
  Languages,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  TKA_GROUP_ORDER,
  TKA_JUMLAH_TRYOUT,
  TKA_LEVELS_LATIHAN,
  TKA_SUBJECTS,
  TKA_TRYOUT_NAMES,
  TRYOUT_DURASI_MENIT,
  TRYOUT_JUMLAH_SOAL,
  getTkaLevelInfo,
  getTkaTopics,
  hitungStatistikPortalTka,
  hitungStatistikTka,
  getTkaSubject,
  parseTkaSubject,
  tkaLatihanPath,
  tkaMateriPath,
  tkaTryoutDetailPath,
  tkaTryoutListPath,
  type TkaSubject,
  type TkaTopicGroup,
} from "@/data/tka/topics";
import {
  fetchTkaLatihanTersedia,
  tkaLatihanTersedia,
} from "@/data/tka/latihan-db";
import { TkaAksesBadge } from "@/components/student/tka/tka-akses-badge";
import { fetchTkaTryouts } from "./tka-tryout-list-page";
import {
  TKA_LATIHAN_GRATIS,
  TKA_TRYOUT_GRATIS,
  tkaTopikPunyaLatihanGratis,
  tkaTryoutGratis,
} from "@/data/tka/akses";

const GROUP_BADGE: Record<TkaTopicGroup, string> = {
  Bilangan:
    "border-teal-200/80 bg-teal-50 text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200",
  "Geometri, Pengukuran & Satuan":
    "border-emerald-200/80 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200",
  Data:
    "border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200",
  "Membaca Sastra":
    "border-sky-200/80 bg-sky-50 text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-200",
  "Membaca Informasi":
    "border-violet-200/80 bg-violet-50 text-violet-800 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-200",
};

const SUBJECT_ICON: Record<TkaSubject, typeof Calculator> = {
  matematika: Calculator,
  "bahasa-indonesia": Languages,
};

export default function TkaPortalPage() {
  const { mapel: mapelParam } = useParams();
  // Mata pelajaran dibaca dari URL (bukan state lokal) supaya
  // tautan menu /dashboard/tka/:mapel selalu menampilkan mapel
  // yang benar walau komponen tidak di-mount ulang.
  const mapel: TkaSubject = parseTkaSubject(mapelParam) ?? "matematika";
  const [query, setQuery] = useState("");

  const subject = getTkaSubject(mapel);
  const allTopics = useMemo(() => getTkaTopics(mapel), [mapel]);
  // Ketersediaan set latihan dari database (satu kueri per mapel).
  const [tersedia, setTersedia] = useState<Set<string> | null>(null);
  useEffect(() => {
    let active = true;
    fetchTkaLatihanTersedia(mapel).then((hasil) => {
      if (active) setTersedia(hasil);
    });
    return () => {
      active = false;
    };
  }, [mapel]);
  // Ketersediaan tryout dari database yang sama dengan halaman
  // daftar tryout, supaya kartu portal tidak menjanjikan
  // "Mulai Tryout" untuk tryout yang belum bisa dibuka akun ini.
  const [tryoutStatus, setTryoutStatus] = useState<
    | { kind: "memuat" }
    | { kind: "siap"; names: Set<string> }
    | { kind: "galat" }
  >({ kind: "memuat" });
  useEffect(() => {
    let active = true;
    setTryoutStatus({ kind: "memuat" });
    fetchTkaTryouts(mapel)
      .then((rows) => {
        if (active)
          setTryoutStatus({ kind: "siap", names: new Set(rows.map((r) => r.name)) });
      })
      .catch(() => {
        if (active) setTryoutStatus({ kind: "galat" });
      });
    return () => {
      active = false;
    };
  }, [mapel]);
  // Total portal — dihitung dari data topik per mata pelajaran
  // (hitungStatistikTka), bukan angka tetap: Matematika
  // 23 topik/69 set + Bahasa Indonesia 12 topik/36 set =
  // 35 topik/105 set/16 tryout.
  const statistikPortal = hitungStatistikPortalTka();
  const jumlahTopikPortal = statistikPortal.jumlahTopik;
  const jumlahSetPortal = statistikPortal.jumlahSetLatihan;
  const jumlahTryoutPortal = statistikPortal.jumlahTryout;
  const topics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allTopics;
    return allTopics.filter(
      (t) =>
        t.judul.toLowerCase().includes(q) ||
        t.deskripsi.toLowerCase().includes(q) ||
        t.kelompok.toLowerCase().includes(q)
    );
  }, [query, allTopics]);

  const groups = useMemo(
    () =>
      TKA_GROUP_ORDER[mapel].map((group) => ({
        group,
        items: topics.filter((t) => t.kelompok === group),
      })).filter((g) => g.items.length > 0),
    [topics, mapel]
  );

  const statistikMapel = hitungStatistikTka(mapel);
  const jumlahTopik = statistikMapel.jumlahTopik;
  const jumlahSetLatihan = statistikMapel.jumlahSetLatihan;

  return (
    <div className="space-y-6">
      {/* Hero portal — gaya B: cerah, mint/krem, hijau tua. */}
      <div className="card-premium relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-6 dark:from-emerald-950/60 dark:via-slate-900 dark:to-slate-900 sm:p-8">
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-emerald-300">
              <GraduationCap className="h-4 w-4" />
              Persiapan TKA · SD/MI Kelas 6 · Fase C
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Portal Persiapan TKA
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Belajar bertahap seperti OneDumind: pilih mata pelajaran, baca
              materinya, kerjakan 15 soal latihannya di tiap level, lalu uji
              dirimu lewat tryout. Tiap mata pelajaran ada 1 set latihan
              gratis ({TKA_LATIHAN_GRATIS[mapel].label}) dan tryout{" "}
              {TKA_TRYOUT_GRATIS} gratis; set latihan dan tryout lainnya
              khusus Premium.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant="muted">{TKA_SUBJECTS.length} mata pelajaran</Badge>
              <Badge variant="muted">{jumlahTopikPortal} topik</Badge>
              <Badge variant="muted">{jumlahSetPortal} set latihan</Badge>
              <Badge variant="muted">{jumlahTryoutPortal} tryout</Badge>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-3 gap-2 text-center sm:w-64 lg:w-80">
            {[
              { icon: BookOpen, label: "Materi", value: `${jumlahTopikPortal} topik` },
              { icon: PenLine, label: "Latihan", value: `${jumlahSetPortal} set` },
              { icon: Trophy, label: "Tryout", value: `${jumlahTryoutPortal} kali` },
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

      {/* Pilih mata pelajaran. */}
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2" role="tablist" aria-label="Pilih mata pelajaran TKA">
          {TKA_SUBJECTS.map((s) => {
            const Icon = SUBJECT_ICON[s.id];
            const aktif = mapel === s.id;
            // Pil statistik per mata pelajaran — dihitung dari
            // data topik mapel ini, bukan angka tetap.
            const statistik = hitungStatistikTka(s.id);
            return (
              <Link
                key={s.id}
                to={`/dashboard/tka/${s.id}`}
                role="tab"
                aria-selected={aktif}
                className={cn(
                  "card-premium flex items-start gap-3 rounded-2xl border p-4 text-left transition-shadow hover:shadow-md",
                  aktif && "border-teal-600 ring-2 ring-teal-600/30 dark:border-emerald-400"
                )}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white dark:bg-emerald-500 dark:text-slate-950">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
                    {s.label}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                    {s.deskripsi}
                  </span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    <Badge variant="muted">{statistik.jumlahTopik} topik</Badge>
                    <Badge variant="muted">
                      {statistik.jumlahSetLatihan} set latihan
                    </Badge>
                    <Badge variant="muted">{statistik.jumlahTryout} tryout</Badge>
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
        <div className="relative sm:w-72 sm:self-end lg:w-80">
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
            15 soal per level (5 Pilihan Ganda, 5 Benar/Salah, 5 Jawaban
            Ganda) dalam satu halaman, tanpa timer. Ada 3 level per topik:
            Mudah, Sedang, dan Sukar.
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
            {TKA_JUMLAH_TRYOUT} tryout ({TKA_TRYOUT_NAMES[0]} sampai{" "}
            {TKA_TRYOUT_NAMES[TKA_TRYOUT_NAMES.length - 1]}), masing-masing{" "}
            {TRYOUT_JUMLAH_SOAL} soal dalam {TRYOUT_DURASI_MENIT} menit. Isi
            Data Diri dulu, lalu kerjakan seperti tryout GradeUp biasa —
            hasilnya tersimpan.
          </CardContent>
        </Card>
      </div>

      {/* Daftar topik per kelompok */}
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {items.map((topic) => {
              const latihanTersedia = TKA_LEVELS_LATIHAN.some((level) =>
                tkaLatihanTersedia(tersedia, mapel, topic.slug, level.id)
              );
              return (
                <Card key={topic.slug} className="card-premium flex flex-col">
                  <CardContent className="flex flex-1 flex-col gap-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-700 text-sm font-extrabold text-white dark:bg-emerald-500 dark:text-slate-950">
                        {topic.nomor}
                      </span>
                      <span className="flex flex-col items-end gap-1.5">
                        <Badge variant="outline" className={cn(GROUP_BADGE[topic.kelompok])}>
                          {topic.kelompok}
                        </Badge>
                        {/* Satu lencana akses saja per kartu topik:
                            topik yang memuat set gratis (Pecahan
                            Senilai / B01) tampil "Mudah Gratis",
                            topik lain "Premium" — jangan keduanya
                            sekaligus, membingungkan. */}
                        <span className="flex flex-wrap justify-end gap-1.5">
                          {tkaTopikPunyaLatihanGratis(mapel, topic.slug) ? (
                            <TkaAksesBadge
                              gratis
                              label={`${getTkaLevelInfo(TKA_LATIHAN_GRATIS[mapel].level).label} Gratis`}
                            />
                          ) : (
                            <TkaAksesBadge gratis={false} />
                          )}
                        </span>
                      </span>
                    </div>
                    <div>
                      <h3 className="font-extrabold leading-snug">{topic.judul}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {topic.deskripsi}
                      </p>
                    </div>
                    <div className="mt-auto flex flex-col gap-2 pt-1">
                      <Button asChild size="sm" className="h-auto min-h-11 w-full max-w-full justify-between gap-2 whitespace-normal break-words py-2 text-left leading-snug">
                        <Link to={tkaMateriPath(mapel, topic.slug)}>
                          <span className="min-w-0 break-words">Pelajari Materi</span>
                          <ChevronRight className="h-4 w-4 shrink-0" />
                        </Link>
                      </Button>
                      <Button asChild size="sm" variant="outline" className="h-auto min-h-11 w-full max-w-full justify-between gap-2 whitespace-normal break-words py-2 text-left leading-snug">
                        <Link to={tkaLatihanPath(mapel, topic.slug)}>
                          <span className="min-w-0 break-words">
                            Latihan · 3 level × 15 soal {latihanTersedia ? "" : "· segera hadir"}
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0" />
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

      {/* Tryout */}
      <section aria-label="Tryout TKA">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-extrabold tracking-tight">
            Tryout {subject.label}
          </h2>
          <Badge variant="muted">{TKA_JUMLAH_TRYOUT} tryout</Badge>
          <Badge variant="muted">
            {TRYOUT_JUMLAH_SOAL} soal · {TRYOUT_DURASI_MENIT} menit
          </Badge>
          <Button asChild variant="link" size="sm" className="ml-auto gap-1">
            <Link to={tkaTryoutListPath(mapel)}>
              Lihat semua tryout <ChevronRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TKA_TRYOUT_NAMES.map((name, i) => {
              const tersedia =
                tryoutStatus.kind === "siap" && tryoutStatus.names.has(name);
              const belumTersedia =
                tryoutStatus.kind === "siap" && !tryoutStatus.names.has(name);
              return (
              <Link
                key={name}
                to={tersedia ? tkaTryoutDetailPath(mapel, name) : tkaTryoutListPath(mapel)}
                aria-label={
                  tersedia
                    ? `Mulai tryout ${name}`
                    : belumTersedia
                      ? `Tryout ${name} belum tersedia`
                      : `Lihat daftar tryout ${name}`
                }
                className={cn(
                  "card-premium group flex items-center gap-3 rounded-2xl border p-4 transition-shadow hover:shadow-md",
                  belumTersedia && "opacity-70"
                )}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-sm font-extrabold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-extrabold group-hover:text-teal-700 dark:group-hover:text-emerald-300">
                    {name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {tersedia
                      ? `Mulai Tryout · ${TRYOUT_JUMLAH_SOAL} soal · ${TRYOUT_DURASI_MENIT} menit`
                      : belumTersedia
                        ? `Belum tersedia · ${TRYOUT_JUMLAH_SOAL} soal · ${TRYOUT_DURASI_MENIT} menit`
                        : tryoutStatus.kind === "galat"
                          ? "Lihat daftar tryout"
                          : "Memeriksa ketersediaan…"}
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <TkaAksesBadge gratis={tkaTryoutGratis(name)} />
                    {tryoutStatus.kind === "siap" && (
                      <Badge variant={tersedia ? "success" : "muted"}>
                        {tersedia ? "Tersedia" : "Belum tersedia"}
                      </Badge>
                    )}
                  </span>
                </span>
              </Link>
              );
            })}
        </div>
      </section>

      <p className="text-center text-xs text-muted-foreground">
        {jumlahTopik} topik · {jumlahSetLatihan} set latihan (3 level per topik) ·{" "}
        {TKA_JUMLAH_TRYOUT} tryout
      </p>
    </div>
  );
}
