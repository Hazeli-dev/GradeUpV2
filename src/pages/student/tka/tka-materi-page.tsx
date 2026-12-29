// Halaman materi TKA — /dashboard/tka/:jenjang/:mapel/materi/:topik
// Matematika SD: materi terstruktur dari topics.ts (Pendahuluan,
// Materi Inti, "Mengapa penting?", Ringkasan). Topik lain
// (Bahasa Indonesia SD dan seluruh SMP/SMA): materi dibaca dari
// pelajaran kursus TKA di database (materi-db.ts) dan dirender
// di iframe sandbox tanpa skrip. Tombol: kembali ke portal, ke
// latihan terkait, dan ke materi berikutnya (di dalam mapel
// yang sama). Materi yang belum terbit / belum bisa dibuka
// akun menampilkan status jujur, bukan halaman kosong.

import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Crown,
  Lightbulb,
  PenLine,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/shared/states";
import { QuestionText } from "@/components/shared/question-text";
import { MATH_HTML_CSS, renderMathInHtml } from "@/lib/math-html";
import { VideoPenjelasan } from "@/components/course/VideoPenjelasan";
import { useStudentMembership } from "@/hooks/use-student-membership";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import {
  fetchTkaMateri,
  fetchTkaMatematikaSdVideo,
  type TkaMateriDb,
} from "@/data/tka/materi-db";
import {
  getNextTkaTopic,
  getTkaTopic,
  getTkaTopics,
  getTkaSubject,
  parseTkaJenjang,
  parseTkaSubject,
  tkaMapelTersedia,
  tkaLatihanPath,
  tkaMateriPath,
  tkaPortalPath,
} from "@/data/tka/topics";
import { pesanErrorSiswa } from "@/lib/pesan-error";

type MateriDbState =
  | { status: "memuat" }
  | { status: "siap"; materi: TkaMateriDb }
  | { status: "kosong" }
  | { status: "galat"; pesan: string };

export default function TkaMateriPage() {
  const { jenjang: jenjangParam, mapel: mapelParam, topik: slug } = useParams();
  const jenjang = parseTkaJenjang(jenjangParam);
  const mapel = parseTkaSubject(mapelParam);
  const topic =
    jenjang && mapel && tkaMapelTersedia(jenjang, mapel) && slug
      ? getTkaTopic(jenjang, mapel, slug)
      : undefined;
  const [materiDb, setMateriDb] = useState<MateriDbState>({ status: "memuat" });
  const { isPremium, isLoading: memuatMembership } = useStudentMembership();
  const { openUpgrade } = useUpgradeModal();
  const [tinggiIframe, setTinggiIframe] = useState(640);
  // Video penjelasan level pelajaran Matematika SD (materi portal
  // terstruktur, ID video dibaca dari course_lessons).
  const [videoSdId, setVideoSdId] = useState<string | null>(null);

  // Materi selalu dibuka dari atas, bukan mewarisi posisi gulir
  // daftar topik portal yang panjang.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [jenjang, mapel, slug]);

  // Materi dari database untuk semua topik kecuali Matematika
  // SD (terstruktur di topics.ts).
  const materiDariDb = !(jenjang === "sd" && mapel === "matematika");

  useEffect(() => {
    if (!materiDariDb || !jenjang || !mapel || !topic) return;
    let active = true;
    setMateriDb({ status: "memuat" });
    setTinggiIframe(640);
    fetchTkaMateri(jenjang, mapel, topic.slug)
      .then((hasil) => {
        if (!active) return;
        setMateriDb(hasil ? { status: "siap", materi: hasil } : { status: "kosong" });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setMateriDb({
          status: "galat",
          pesan: pesanErrorSiswa(err, "Gagal memuat materi."),
        });
      });
    return () => {
      active = false;
    };
  }, [jenjang, mapel, topic?.slug, materiDariDb]);

  useEffect(() => {
    if (materiDariDb || !topic) return;
    let active = true;
    setVideoSdId(null);
    fetchTkaMatematikaSdVideo(topic.slug)
      .then((hasil) => {
        if (active) setVideoSdId(hasil);
      })
      .catch(() => {
        // Video opsional: gagal memuat ID tidak menghalangi materi.
        if (active) setVideoSdId(null);
      });
    return () => {
      active = false;
    };
  }, [materiDariDb, topic?.slug]);

  if (!jenjang || !mapel || !topic) {
    return <Navigate to="/dashboard/tka" replace />;
  }

  const subject = getTkaSubject(jenjang, mapel);
  const jumlahTopik = getTkaTopics(jenjang, mapel).length;
  const next = getNextTkaTopic(jenjang, mapel, topic.slug);
  const materi = topic.materi;

  return (
    // sm:pb-20: ruang bawah ekstra khusus halaman materi agar isi
    // terakhir tidak tertutup tombol chat melayang (fixed bottom-7
    // right-7, h-14 di sm ke atas); padding bawah main hanya sm:py-8.
    // Grid materi xl:pr-16: selokan kanan selebar tombol itu agar
    // ujung kartu kolom kanan sticky (Mengapa Penting?/Ringkasan)
    // tidak tertutup saat halaman di posisi atas.
    <div className="mx-auto w-full max-w-4xl space-y-5 sm:pb-20 lg:max-w-5xl xl:max-w-[1280px]">
      <nav aria-label="Jalur kembali" className="flex flex-wrap items-center gap-2 text-sm">
        <Button asChild variant="ghost" size="sm" className="gap-1 pl-1">
          <Link to={tkaPortalPath(jenjang, mapel)}>
            <ArrowLeft className="h-4 w-4" /> Portal TKA · {subject.label}
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="text-muted-foreground">Topik {topic.nomor} dari {jumlahTopik}</span>
      </nav>

      <header className="card-premium rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-6 dark:from-emerald-950/60 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="h-auto max-w-full whitespace-normal break-words text-left leading-snug">{topic.kelompok}</Badge>
          <Badge variant="muted">{subject.labelLengkap}</Badge>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          {topic.nomor}. {topic.judul}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {topic.deskripsi}
        </p>
      </header>

      {materiDariDb ? (
        materiDb.status === "memuat" ? (
          <PageSkeleton />
        ) : materiDb.status === "galat" ? (
          <ErrorState
            message={`Materi tidak bisa dimuat: ${materiDb.pesan}`}
            onRetry={() => window.location.reload()}
          />
        ) : materiDb.status === "kosong" ? (
          !memuatMembership && isPremium !== true ? (
            <EmptyState
              title="Materi ini khusus Premium"
              description={`Materi ${topic.judul} (${subject.label}) hanya bisa dibuka siswa dengan Premium aktif. Yang gratis untuk ${subject.label}: 1 set latihan dan tryout ANCHOR — atau aktifkan Premium untuk membuka semua materi, latihan, dan tryout TKA.`}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={openUpgrade} className="gap-2">
                    <Crown className="h-4 w-4" /> Aktifkan Premium
                  </Button>
                  <Button asChild variant="outline" className="gap-2">
                    <Link to={tkaLatihanPath(jenjang, mapel, topic.slug)}>
                      <PenLine className="h-4 w-4" /> Kerjakan Latihan
                    </Link>
                  </Button>
                </div>
              }
            />
          ) : (
            <EmptyState
              title="Materi ini sedang disiapkan"
              description={`Materi ${topic.judul} (${subject.label}) sedang disiapkan. Sambil menunggu, kamu bisa mengerjakan latihannya dulu.`}
              action={
                <Button asChild className="gap-2">
                  <Link to={tkaLatihanPath(jenjang, mapel, topic.slug)}>
                    <PenLine className="h-4 w-4" /> Kerjakan Latihan Dulu
                  </Link>
                </Button>
              }
            />
          )
        ) : (
          <>
          {materiDb.materi.youtubeVideoId ? (
            <div className="card-premium rounded-3xl pb-5">
              <VideoPenjelasan
                videoId={materiDb.materi.youtubeVideoId}
                sectionTitle={topic.judul}
              />
            </div>
          ) : null}
          <Card className="card-premium overflow-hidden">
            <CardContent className="p-0">
              <iframe
                title={materiDb.materi.title}
                sandbox="allow-same-origin"
                srcDoc={`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;padding:0;background:#fffdf5;}.tka-materi p{white-space:pre-line;}${MATH_HTML_CSS}</style></head><body>${renderMathInHtml(materiDb.materi.html)}</body></html>`}
                style={{ height: tinggiIframe }}
                className="block w-full border-0 bg-[#fffdf5]"
                onLoad={(event) => {
                  const doc = event.currentTarget.contentDocument;
                  const tinggi = Math.max(
                    doc?.documentElement?.scrollHeight ?? 0,
                    doc?.body?.scrollHeight ?? 0
                  );
                  if (tinggi > 0) setTinggiIframe(tinggi);
                }}
              />
            </CardContent>
          </Card>
          </>
        )
      ) : !materi ? (
        <EmptyState
          title="Materi ini sedang disiapkan"
          description={`Materi ${topic.judul} (${subject.label}) sedang disiapkan. Sambil menunggu, kamu bisa menjelajahi topik ${subject.label} lainnya dari portal TKA.`}
          action={
            <Button asChild className="gap-2">
              <Link to={tkaPortalPath(jenjang, mapel)}>
                <BookOpen className="h-4 w-4" /> Kembali ke Portal TKA
              </Link>
            </Button>
          }
        />
      ) : (
        <>
        {videoSdId ? (
          <div className="card-premium rounded-3xl pb-5">
            <VideoPenjelasan videoId={videoSdId} sectionTitle={topic.judul} />
          </div>
        ) : null}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start xl:pr-16">
          <div className="min-w-0 space-y-5">
          <Card className="card-premium">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <BookOpen className="h-5 w-5 text-teal-600 dark:text-emerald-400" />
                Pendahuluan
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed sm:text-base"><QuestionText text={materi.pendahuluan} inline /></p>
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
                    <QuestionText text={poin} inline />
                  </li>
                ))}
              </ul>

              <div className="rounded-2xl border border-amber-500/40 bg-amber-50/80 p-4 dark:bg-amber-950/30">
                <p className="flex items-center gap-2 font-bold">
                  <Lightbulb className="h-4 w-4 shrink-0" />
                  Contoh Soal
                </p>
                <p className="mt-2 text-sm font-semibold leading-relaxed sm:text-base">
                  <QuestionText text={materi.contoh.soal} inline />
                </p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
                  {materi.contoh.langkah.map((langkah, i) => (
                    <li key={i}><QuestionText text={langkah} inline /></li>
                  ))}
                </ol>
                <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-sm font-bold text-teal-800 dark:bg-slate-900 dark:text-emerald-200">
                  Jawaban: <QuestionText text={materi.contoh.jawaban} inline />
                </p>
              </div>
            </CardContent>
          </Card>

          </div>
          <div className="min-w-0 space-y-5 xl:sticky xl:top-6">
          <Card className="card-premium">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Mengapa Penting?</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed sm:text-base"><QuestionText text={materi.mengapaPenting} inline /></p>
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
                    <QuestionText text={butir} inline />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          </div>
        </div>
        </>
      )}

      {/* Navigasi bawah: di HP tombol selebar layar dan teks panjang
          (judul materi berikutnya) membungkus ke baris baru — Button
          bawaan whitespace-nowrap + h-10 membuat teks meluber keluar
          layar. flex-1 hanya di sm ke atas (di flex-col ia menyempitkan
          tombol); di mobile pakai w-full + min-h-12. */}
      <div className="flex w-full max-w-full flex-col gap-2 sm:flex-row xl:mx-auto xl:max-w-5xl">
        <Button asChild className="h-auto min-h-12 w-full max-w-full gap-2 whitespace-normal break-words px-4 py-3 text-center leading-snug sm:w-auto sm:flex-1">
          <Link to={tkaLatihanPath(jenjang, mapel, topic.slug)}>
            <PenLine className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">Kerjakan Latihan (3 level · 15 soal)</span>
          </Link>
        </Button>
        {next ? (
          <Button asChild variant="outline" className="h-auto min-h-12 w-full max-w-full gap-2 whitespace-normal break-words px-4 py-3 text-center leading-snug sm:w-auto sm:flex-1">
            <Link to={tkaMateriPath(jenjang, mapel, next.slug)}>
              <span className="min-w-0 break-words">Materi Berikutnya: {next.judul}</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline" className="h-auto min-h-12 w-full max-w-full gap-2 whitespace-normal break-words px-4 py-3 text-center leading-snug sm:w-auto sm:flex-1">
            <Link to={tkaPortalPath(jenjang, mapel)}>
              <span className="min-w-0 break-words">Kembali ke Portal TKA</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
