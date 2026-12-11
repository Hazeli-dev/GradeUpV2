/**
 * Halaman Latihan TKA (siswa) — /dashboard/tka-latihan.
 *
 * Memuat 10 soal TKA dari bank soal lewat RPC
 * `get_tka_practice_questions` (kategori Matematika, kelas 6):
 * 2 soal per level, urutan menanjak L1–L5. Bila RPC belum tersedia
 * (migrasi belum diterapkan) atau bank soal belum punya 10 soal TKA,
 * halaman memakai 10 soal contoh Pecahan Senilai yang dibundel di
 * `src/data/tka-sample.ts` dan menampilkan pemberitahuan jujur bahwa
 * yang tampil adalah soal contoh.
 *
 * Ini jalur LATIHAN, bukan ujian resmi: kunci & pembahasan memang
 * dimuat bersama soal supaya umpan balik langsung muncul seperti
 * OneDumind. Ujian berwaktu / tryout tetap lewat mesin ujian server.
 */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/states";
import { supabase } from "@/lib/supabase";
import TkaQuiz from "@/components/student/tka-quiz";
import {
  TKA_SAMPLE_CATEGORY,
  TKA_SAMPLE_GRADE,
  TKA_SAMPLE_QUESTIONS,
  TKA_SAMPLE_TOPIC,
} from "@/data/tka-sample";
import {
  fromDbRow,
  sortQuizByLevel,
  type TkaQuestion,
} from "@/utils/complex-questions";

export default function TkaQuizPage() {
  const [questions, setQuestions] = useState<TkaQuestion[]>([]);
  const [source, setSource] = useState<"bank" | "contoh">("contoh");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc(
          "get_tka_practice_questions",
          {
            p_category: TKA_SAMPLE_CATEGORY,
            p_grade: TKA_SAMPLE_GRADE,
            p_limit: 10,
          }
        );
        if (!active) return;
        if (!error && Array.isArray(data) && data.length >= 10) {
          setQuestions(
            sortQuizByLevel(
              (data as Record<string, unknown>[]).map((row) => fromDbRow(row))
            )
          );
          setSource("bank");
          return;
        }
        // Bank soal belum punya 10 soal TKA (atau RPC belum ada):
        // pakai soal contoh supaya halaman tetap bisa dipakai.
        setQuestions(sortQuizByLevel(TKA_SAMPLE_QUESTIONS));
        setSource("contoh");
      } catch {
        if (!active) return;
        setQuestions(sortQuizByLevel(TKA_SAMPLE_QUESTIONS));
        setSource("contoh");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Latihan TKA — ${TKA_SAMPLE_TOPIC}`}
        description="Latihan 10 soal ala TKA: Pilihan Ganda, Benar/Salah, dan Jawaban Ganda. Urutan menanjak dari Level 1 ke Level 5."
        actions={
          <Button variant="outline" asChild className="gap-2">
            <Link to="/dashboard/exams">
              <BookOpen className="h-4 w-4" />
              Lihat Daftar Ujian
            </Link>
          </Button>
        }
      />

      {source === "contoh" && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm leading-relaxed">
          <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <p>
            <strong>Soal contoh.</strong> Bank soal belum punya 10 soal
            TKA {TKA_SAMPLE_TOPIC} untuk kelas {TKA_SAMPLE_GRADE}, jadi
            halaman ini menampilkan 10 soal contoh. Admin bisa menambah
            soal TKA lewat Bank Soal atau impor Excel, lalu halaman ini
            otomatis memakai soal dari bank soal.
          </p>
        </div>
      )}

      <TkaQuiz
        questions={questions}
        title={`Latihan TKA — ${TKA_SAMPLE_TOPIC}`}
        subtitle="Jawaban terkunci sesudah dipilih. Soal Benar/Salah benar bila ketiga pernyataan benar; soal Jawaban Ganda benar bila pilihanmu persis sama dengan kunci."
      />
    </div>
  );
}
