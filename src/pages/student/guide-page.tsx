import { BookOpen, ClipboardList, GraduationCap, Trophy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { OPEN_WELCOME_TOUR_EVENT } from "@/components/student/welcome-tour";

const TOPICS = [
  {
    icon: GraduationCap,
    title: "Lengkapi jenjang dan kelas",
    body: "Isi jenjang dan kelasmu di dashboard atau Pengaturan supaya materi, paket ujian, dan pengumuman sesuai kelasmu.",
  },
  {
    icon: BookOpen,
    title: "Materi sesuai kelasmu",
    body: "Bagian \"Untuk Kelasmu\" di Overview merekomendasikan materi dan paket ujian untuk jenjang dan kelasmu.",
  },
  {
    icon: ClipboardList,
    title: "Ujian dan ulangi soal yang salah",
    body: "Kerjakan paket ujian, lalu latih lagi soal yang salah di Hasil Belajar lewat menu \"Ulangi Soal yang Salah\".",
  },
  {
    icon: Trophy,
    title: "XP, badge, dan streak",
    body: "Belajar dan ujian memberimu XP dan badge pencapaian. Jaga streak belajar harianmu tetap menyala.",
  },
];

export default function GuidePage() {
  const openTour = () => {
    window.dispatchEvent(new Event(OPEN_WELCOME_TOUR_EVENT));
  };

  return (
    <div className="relative space-y-6 pb-8">
      <PageHeader
        title="Panduan GradeUp"
        description="Kenalan lagi dengan cara belajar di GradeUp, kapan saja kamu mau."
      />

      <Card className="rounded-3xl border-emerald-400/30 bg-gradient-to-br from-[#fdf6e3] to-emerald-50 p-6 dark:from-slate-900 dark:to-emerald-950/40 sm:p-8">
        <h2 className="text-xl font-black">Panduan langkah demi langkah</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
          Lima langkah singkat untuk mengenal GradeUp: kelasmu, materi sesuai
          kelas, paket ujian dan ulangi soal yang salah, sampai XP, badge,
          dan streak.
        </p>
        <Button className="mt-5" onClick={openTour}>
          Buka Panduan
        </Button>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {TOPICS.map((topic) => (
          <Card key={topic.title} className="rounded-3xl p-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/15 dark:bg-emerald-950/50 dark:text-emerald-400">
              <topic.icon className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-bold">{topic.title}</h3>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">
              {topic.body}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}
