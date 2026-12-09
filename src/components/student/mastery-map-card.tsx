import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Map as MapIcon, RotateCcw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/lib/supabase";

/**
 * Peta Penguasaan per Topik di Hasil Belajar.
 * Topik = judul paket ujian (taksonomi nyata GradeUp; tidak
 * ada kolom topik/bab). Data dari RPC get_my_topic_mastery:
 * jawaban terbaru per soal dari maks 50 ujian selesai
 * terakhir, hanya soal yang dijawab yang dihitung.
 * Status: <5 soal dijawab = Baru Mulai (data belum cukup),
 * <60% Perlu Latihan, 60-79% Berkembang, >=80% Kuat.
 * Urut terlemah dulu. RPC gagal -> pesan jujur + coba lagi.
 */

interface TopicMastery {
  exam_id: string;
  topic: string;
  subject: string | null;
  topic_grade: number | null;
  topic_level: string | null;
  answered: number;
  correct: number;
  percent: number;
  status: "baru_mulai" | "perlu_latihan" | "berkembang" | "kuat";
  last_answered_at: string | null;
  recommended_exam_id: string | null;
  recommended_exam_title: string | null;
  recommended_exam_grade: number | null;
}

interface MasteryMap {
  has_attempts: boolean;
  unmapped_attempts: number;
  total_answered: number;
  total_correct: number;
  topics: TopicMastery[];
}

const STATUS_LABEL: Record<TopicMastery["status"], string> = {
  baru_mulai: "Baru Mulai",
  perlu_latihan: "Perlu Latihan",
  berkembang: "Berkembang",
  kuat: "Kuat",
};

function statusBadgeVariant(
  status: TopicMastery["status"],
): "outline" | "warning" | "success" {
  if (status === "kuat") return "success";
  if (status === "perlu_latihan") return "warning";
  return "outline";
}

export function MasteryMapCard() {
  const [data, setData] = useState<MasteryMap | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: result, error } = await supabase.rpc(
      "get_my_topic_mastery",
    );
    setLoading(false);
    if (error || !result) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setData(result as MasteryMap);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Card className="relative overflow-hidden rounded-3xl border-emerald-400/20 bg-gradient-to-br from-emerald-50 to-teal-50 p-5 dark:from-emerald-950/40 dark:to-teal-950/40 sm:p-6">
      <div className="relative">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <MapIcon className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-bold">Peta Penguasaan per Topik</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Topik terlemah tampil paling atas, dihitung dari jawaban
              terakhirmu pada tiap soal. Soal yang tidak dijawab tidak
              dihitung salah.
            </p>
          </div>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Memuat peta penguasaan…
          </p>
        ) : failed || !data ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted-foreground">
              Peta penguasaan belum bisa dimuat. Hasil ujianmu tetap aman
              tersimpan.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void load()}
            >
              Coba Lagi
            </Button>
          </div>
        ) : data.topics.length === 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {data.has_attempts
                ? "Belum ada jawaban pada paket ujian bertopik yang bisa dipetakan. Kerjakan satu paket ujian untuk mulai melihat peta penguasaanmu."
                : "Kamu belum menyelesaikan ujian. Kerjakan paket ujian pertamamu, lalu peta penguasaan per topik akan muncul di sini."}
            </p>
            <Button asChild size="sm" className="shrink-0">
              <Link to="/dashboard/exams">Lihat Paket Ujian</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="mt-4 text-sm text-muted-foreground">
              Dari {data.total_answered} soal yang kamu jawab,{" "}
              {data.total_correct} benar pada {data.topics.length} topik.
              {data.total_answered < 20
                ? " Kerjakan ujian lagi agar peta ini lebih akurat."
                : ""}
            </p>
            <ul className="mt-4 space-y-3">
              {data.topics.map((topic) => (
                <li
                  key={topic.exam_id}
                  className="rounded-2xl border border-emerald-900/10 bg-white/70 p-4 dark:border-emerald-400/10 dark:bg-white/5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold leading-snug">
                        {topic.topic}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {[topic.subject, topic.topic_level]
                          .filter(Boolean)
                          .join(" · ")}
                        {topic.topic_grade
                          ? ` · Kelas ${topic.topic_grade}`
                          : ""}
                      </p>
                    </div>
                    <Badge variant={statusBadgeVariant(topic.status)}>
                      {STATUS_LABEL[topic.status]}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <Progress
                      value={topic.percent}
                      className="h-2.5 flex-1"
                      aria-label={`Penguasaan ${topic.topic}: ${topic.percent} persen`}
                    />
                    <span className="shrink-0 text-sm font-bold">
                      {topic.percent}%
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {topic.correct} benar dari {topic.answered} soal
                    dijawab.
                    {topic.status === "baru_mulai"
                      ? ` Baru ${topic.answered} soal — kerjakan ujian lagi agar penilaian topik ini lebih akurat.`
                      : ""}
                  </p>
                  {(topic.status === "perlu_latihan" ||
                    topic.status === "berkembang") && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {topic.recommended_exam_id ? (
                        <Button asChild size="sm">
                          <Link
                            to={`/dashboard/exams/${topic.recommended_exam_id}`}
                          >
                            Latihan: {topic.recommended_exam_title}
                            {topic.recommended_exam_grade
                              ? ` (Kelas ${topic.recommended_exam_grade})`
                              : ""}
                          </Link>
                        </Button>
                      ) : null}
                      <Button asChild size="sm" variant="outline">
                        <Link to="/dashboard/results/ulangi-soal-salah">
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                          Ulangi Soal yang Salah
                        </Link>
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {data.unmapped_attempts > 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Catatan: {data.unmapped_attempts} ujian lama tidak terhubung
                ke paket bertopik, jadi tidak masuk peta ini.
              </p>
            ) : null}
          </>
        )}
      </div>
    </Card>
  );
}
