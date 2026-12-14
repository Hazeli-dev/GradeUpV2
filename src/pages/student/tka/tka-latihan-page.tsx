// Halaman latihan TKA — /dashboard/tka/latihan/:mapel/:topik
// (pemilih level) dan /dashboard/tka/latihan/:mapel/:topik/:level
// (kuis). Satu set latihan = 15 soal satu halaman, tanpa timer,
// memakai komponen TkaQuiz: 5 Pilihan Ganda + 5 Benar/Salah +
// 5 Jawaban Ganda, level menanjak di dalam set. Komposisi set
// divalidasi (`fetchTkaLatihanSet` di latihan-db.ts): set yang
// komposisinya salah TIDAK ditampilkan sebagai kuis — halaman
// menampilkan rincian kekurangannya supaya tim materi bisa
// memperbaiki. Sumber soal: DATABASE lewat RPC
// `get_tka_latihan_set` (lihat `latihan-db.ts`) — bukan lagi
// seed lokal. Set yang belum terbit / belum ada soalnya
// menampilkan status "sedang disiapkan", bukan kuis kosong.

import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Clock3, Crown, PenLine, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { TkaQuiz } from "@/components/student/tka/tka-quiz";
import { TkaAksesBadge } from "@/components/student/tka/tka-akses-badge";
import { useStudentMembership } from "@/hooks/use-student-membership";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { tkaLatihanGratis, tkaLatihanGratisInfo } from "@/data/tka/akses";
import {
  fetchTkaLatihanSet,
  fetchTkaLatihanTersedia,
  tkaLatihanTersedia,
  type LatihanStatus,
} from "@/data/tka/latihan-db";
import {
  LATIHAN_JUMLAH_SOAL,
  TKA_LEVELS_LATIHAN,
  getTkaSubject,
  getTkaTopic,
  getTkaTopics,
  parseTkaLevel,
  parseTkaJenjang,
  parseTkaSubject,
  tkaMapelTersedia,
  tkaLatihanLevelPath,
  tkaLatihanPath,
  tkaMateriPath,
  tkaPortalPath,
  type TkaLevelLatihan,
} from "@/data/tka/topics";

export default function TkaLatihanPage() {
  const { jenjang: jenjangParam, mapel: mapelParam, topik: slug, level: levelParam } =
    useParams();
  const jenjang = parseTkaJenjang(jenjangParam);
  const mapel = parseTkaSubject(mapelParam);
  const topic =
    jenjang && mapel && tkaMapelTersedia(jenjang, mapel) && slug
      ? getTkaTopic(jenjang, mapel, slug)
      : undefined;
  const level: TkaLevelLatihan | null = levelParam
    ? parseTkaLevel(levelParam)
    : null;
  const { isPremium, isLoading: memuatMembership } = useStudentMembership();
  const { openUpgrade } = useUpgradeModal();
  // 1 set gratis per mapel, sisanya Premium (akses.ts).
  const setGratis =
    !!jenjang && !!mapel && !!topic && !!level && tkaLatihanGratis(jenjang, mapel, topic.slug, level);
  const terhalangPremium =
    !!level && !setGratis && !memuatMembership && isPremium !== true;

  // Ketersediaan set (pemilih level) + isi set (kuis) dari database.
  const [tersedia, setTersedia] = useState<Set<string> | null>(null);
  const [status, setStatus] = useState<LatihanStatus | null>(null);
  const [memuat, setMemuat] = useState(false);

  useEffect(() => {
    if (!jenjang || !mapel || !topic) return;
    // Pemilih level: satu kueri ketersediaan untuk seluruh mapel.
    if (!levelParam) {
      let active = true;
      setTersedia(null);
      fetchTkaLatihanTersedia(jenjang, mapel).then((hasil) => {
        if (active) setTersedia(hasil);
      });
      return () => {
        active = false;
      };
    }
    // Kuis: ambil satu set lewat RPC. Set Premium tidak diambil
    // untuk siswa tanpa Premium aktif (RPC juga menolak di
    // server) — halaman menampilkan pesan Premium.
    if (!level) return;
    if (!setGratis && (memuatMembership || isPremium !== true)) return;
    let active = true;
    setMemuat(true);
    setStatus(null);
    fetchTkaLatihanSet(jenjang, mapel, topic.slug, level)
      .then((hasil) => {
        if (active) setStatus(hasil);
      })
      .finally(() => {
        if (active) setMemuat(false);
      });
    return () => {
      active = false;
    };
  }, [jenjang, mapel, topic?.slug, levelParam, level, setGratis, memuatMembership, isPremium]);

  if (!jenjang || !mapel || !topic) {
    return <Navigate to="/dashboard/tka" replace />;
  }

  const subject = getTkaSubject(jenjang, mapel);
  const jumlahTopik = getTkaTopics(jenjang, mapel).length;

  // Tanpa segmen :level → halaman pemilih level.
  if (!levelParam) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-5 xl:max-w-6xl">
        <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
          <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
            <Link to={tkaPortalPath(jenjang, mapel)}>
              <ArrowLeft className="h-4 w-4" /> Portal TKA · {subject.label}
            </Link>
          </Button>
          <span className="text-muted-foreground">/</span>
          <span className="text-muted-foreground">Topik {topic.nomor} dari {jumlahTopik}</span>
        </nav>

        <header>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Latihan · {topic.kelompok}</Badge>
            <Badge variant="muted" className="gap-1">
              <Clock3 className="h-3.5 w-3.5" /> Tanpa timer
            </Badge>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Latihan: {topic.judul}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {subject.labelLengkap} · 1 set latihan gratis per mata pelajaran
            ({tkaLatihanGratisInfo(jenjang, mapel).label}); set lainnya Premium. Pilih
            satu level. Setiap level berisi{" "}
            {LATIHAN_JUMLAH_SOAL} soal — 5 Pilihan Ganda, 5 Benar/Salah, dan
            5 Jawaban Ganda — dengan jawaban terkunci setelah dipilih dan
            pembahasan langsung per soal.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-3">
          {TKA_LEVELS_LATIHAN.map((levelInfo, i) => {
            const ada = tkaLatihanTersedia(tersedia, jenjang, mapel, topic.slug, levelInfo.id);
            const gratis = tkaLatihanGratis(jenjang, mapel, topic.slug, levelInfo.id);
            return (
              <Card key={levelInfo.id} className="card-premium flex h-full flex-col">
                <CardHeader className="pb-2">
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-lg font-extrabold text-white dark:bg-emerald-500 dark:text-slate-950">
                      {i + 1}
                    </span>
                    <TkaAksesBadge gratis={gratis} />
                  </span>
                  <CardTitle className="pt-2 text-lg">Level {levelInfo.label}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col gap-3">
                  <p className="text-sm text-muted-foreground">{levelInfo.deskripsi}</p>
                  <p className="text-xs font-semibold text-muted-foreground">
                    {LATIHAN_JUMLAH_SOAL} soal · 5 PG + 5 Benar/Salah + 5 Jawaban Ganda
                  </p>
                  <Button asChild className="mt-auto h-auto min-h-11 w-full max-w-full justify-between gap-2 whitespace-normal break-words py-2 text-left leading-snug" disabled={!ada}>
                    <Link to={tkaLatihanLevelPath(jenjang, mapel, topic.slug, levelInfo.id)}>
                      {!ada
                        ? "Segera hadir"
                        : !gratis && isPremium === false
                          ? "Khusus Premium"
                          : "Mulai Latihan"}
                      <PenLine className="h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <p className="text-center text-sm text-muted-foreground">
          Belum yakin mulai dari mana? Pelajari dulu materinya, lalu mulai
          dari level Mudah.
        </p>
        <div className="flex justify-center">
          <Button asChild variant="outline" className="gap-2">
            <Link to={tkaMateriPath(jenjang, mapel, topic.slug)}>
              <BookOpen className="h-4 w-4" /> Pelajari Materi Dulu
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  // Dengan segmen :level → kuis 15 soal dari database.
  if (!level) {
    return <Navigate to={tkaLatihanPath(jenjang, mapel, topic.slug)} replace />;
  }
  const levelInfo = TKA_LEVELS_LATIHAN.find((l) => l.id === level) ?? TKA_LEVELS_LATIHAN[0];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 xl:max-w-5xl">
      <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
        <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
          <Link to={tkaLatihanPath(jenjang, mapel, topic.slug)}>
            <ArrowLeft className="h-4 w-4" /> Pilih Level
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="text-muted-foreground">Topik {topic.nomor} dari {jumlahTopik}</span>
      </nav>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Latihan · {topic.kelompok}</Badge>
          <Badge variant="muted">Level {levelInfo.label}</Badge>
          <TkaAksesBadge gratis={setGratis} />
          <Badge variant="muted" className="gap-1">
            <Clock3 className="h-3.5 w-3.5" /> Tanpa timer
          </Badge>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Latihan: {topic.judul} — Level {levelInfo.label}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {subject.labelLengkap} · {LATIHAN_JUMLAH_SOAL} soal · 5 Pilihan Ganda
          + 5 Benar/Salah + 5 Jawaban Ganda · {levelInfo.deskripsi} · Jawaban
          terkunci setelah dipilih dan pembahasannya langsung muncul.
        </p>
      </header>

      {terhalangPremium || status?.status === "premium" ? (
        <Card className="card-premium border-amber-500/50">
          <CardContent className="space-y-3 p-5">
            <p className="flex items-center gap-2 font-extrabold text-amber-800 dark:text-amber-200">
              <Crown className="h-5 w-5 shrink-0" />
              Latihan ini khusus Premium
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Set latihan {topic.judul} level {levelInfo.label} (
              {subject.label}) hanya bisa dikerjakan siswa dengan Premium
              aktif. Yang gratis untuk {subject.label}:{" "}
              {tkaLatihanGratisInfo(jenjang, mapel).label} — atau aktifkan Premium untuk
              membuka semua set latihan dan tryout TKA.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={openUpgrade} className="gap-2">
                <Crown className="h-4 w-4" /> Aktifkan Premium
              </Button>
              <Button asChild variant="outline" className="gap-2">
                <Link
                  to={tkaLatihanLevelPath(
                    jenjang,
                    mapel,
                    tkaLatihanGratisInfo(jenjang, mapel).slug,
                    tkaLatihanGratisInfo(jenjang, mapel).level
                  )}
                >
                  Kerjakan yang Gratis
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : memuat || status === null ? (
        <PageSkeleton />
      ) : status.status === "tersedia" ? (
        <TkaQuiz
          questions={status.questions}
          topicTitle={topic.judul}
          mapelLabel={subject.label}
          levelLabel={`Level ${levelInfo.label}`}
        />
      ) : status.status === "gagal-muat" ? (
        <ErrorState
          message={`Latihan tidak bisa dimuat: ${status.pesan}`}
          onRetry={() => window.location.reload()}
        />
      ) : status.status === "komposisi-salah" ? (
        <Card className="card-premium border-amber-500/50">
          <CardContent className="space-y-3 p-5">
            <p className="flex items-center gap-2 font-extrabold text-amber-800 dark:text-amber-200">
              <TriangleAlert className="h-5 w-5 shrink-0" />
              Set soal level ini belum bisa dipakai
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Soal latihan {topic.judul} level {levelInfo.label} sudah ada,
              tetapi komposisinya belum sesuai aturan (15 soal: 5 Pilihan
              Ganda + 5 Benar/Salah + 5 Jawaban Ganda). Kuis tidak ditampilkan
              sampai tim materi memperbaikinya:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-sm font-semibold">
              {status.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            <Button asChild variant="outline" className="gap-2">
              <Link to={tkaLatihanPath(jenjang, mapel, topic.slug)}>
                <ArrowLeft className="h-4 w-4" /> Pilih Level Lain
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          title="Latihan ini sedang disiapkan"
          description={`${LATIHAN_JUMLAH_SOAL} soal latihan level ${levelInfo.label} untuk topik ${topic.judul} (${subject.label}) belum tersedia. Sambil menunggu, pelajari dulu materinya — soalnya menyusul dari Divisi Riset & Materi.`}
          action={
            <Button asChild className="gap-2">
              <Link to={tkaMateriPath(jenjang, mapel, topic.slug)}>
                <BookOpen className="h-4 w-4" /> Pelajari Materi Dulu
              </Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
