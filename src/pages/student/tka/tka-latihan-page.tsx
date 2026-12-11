// Halaman latihan TKA — /dashboard/tka/latihan/:paket/:topik
// 10 soal satu halaman, tanpa timer, memakai komponen TkaQuiz.
// Sumber soal tahap 1: seed lokal (latihan-contoh.ts). Tahap 2:
// ganti `getTkaLatihan` dengan query `questions` (lihat
// `fromDbQuestion` di topics.ts) tanpa mengubah komponen kuis.

import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/states";
import { TkaQuiz } from "@/components/student/tka/tka-quiz";
import { getTkaLatihan } from "@/data/tka/latihan-contoh";
import {
  getTkaTopic,
  tkaMateriPath,
  type TkaPaket,
} from "@/data/tka/topics";

function parsePaket(value: string | undefined): TkaPaket | null {
  if (value === "1" || value === "2" || value === "3") return Number(value) as TkaPaket;
  return null;
}

export default function TkaLatihanPage() {
  const { paket: paketParam, topik: slug } = useParams();
  const paket = parsePaket(paketParam);
  const topic = slug ? getTkaTopic(slug) : undefined;

  if (!paket || !topic) {
    return <Navigate to="/dashboard/tka" replace />;
  }

  const questions = getTkaLatihan(paket, topic.slug);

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

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Latihan · {topic.kelompok}</Badge>
          <Badge variant="secondary" className="gap-1">
            <Clock3 className="h-3.5 w-3.5" /> Tanpa timer
          </Badge>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Latihan: {topic.judul}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Paket {paket} · 10 soal · Level 1 sampai 5 · Jawaban terkunci setelah
          dipilih dan pembahasannya langsung muncul.
        </p>
      </header>

      {questions ? (
        <TkaQuiz
          questions={questions}
          topicTitle={topic.judul}
          paketLabel={`Paket ${paket}`}
        />
      ) : (
        <EmptyState
          title="Latihan ini sedang disiapkan"
          description={`10 soal latihan untuk topik ${topic.judul} (Paket ${paket}) belum tersedia. Sambil menunggu, pelajari dulu materinya — soalnya menyusul dari Divisi Riset & Materi.`}
          action={
            <Button asChild className="gap-2">
              <Link to={tkaMateriPath(paket, topic.slug)}>
                <BookOpen className="h-4 w-4" /> Pelajari Materi Dulu
              </Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
