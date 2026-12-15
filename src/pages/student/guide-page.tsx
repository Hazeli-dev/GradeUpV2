import {
  BookOpen,
  ClipboardList,
  Compass,
  Crown,
  GraduationCap,
  Medal,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import {
  OPEN_WELCOME_TOUR_EVENT,
  WELCOME_TOUR_REPLAY_KEY,
} from "@/constants";

const TOPICS = [
  {
    icon: BookOpen,
    title: "Materi Belajar",
    body: "Belajar materi terstruktur sesuai jenjang dan kelasmu. Lengkapi jenjang dan kelas di dashboard atau Pengaturan agar rekomendasinya tepat.",
  },
  {
    icon: GraduationCap,
    title: "Persiapan TKA",
    body: "Berlatih menghadapi Tes Kemampuan Akademik (TKA) SD, SMP, dan SMA: Matematika dan Bahasa Indonesia, ditambah Bahasa Inggris untuk SMA. Ada jatah 1 latihan + tryout ANCHOR per mapel-jenjang yang bisa dicoba gratis, selebihnya untuk Premium.",
  },
  {
    icon: ClipboardList,
    title: "Paket Ujian",
    body: "Kerjakan latihan dan tryout untuk menguji pemahamanmu, lalu pelajari hasil dan pembahasannya. Paket ujian umumnya untuk Premium.",
  },
  {
    icon: Compass,
    title: "Pusat Belajar",
    body: "Atur dan lanjutkan kegiatan belajarmu dari satu tempat, supaya kamu selalu tahu langkah belajar berikutnya.",
  },
  {
    icon: Medal,
    title: "Pencapaian dan Papan Peringkat",
    body: "Belajar dan mengerjakan ujian memberimu XP serta badge pencapaian. Posisimu dibandingkan dengan siswa lain bisa dilihat di Papan Peringkat.",
  },
  {
    icon: Crown,
    title: "Upgrade Premium",
    body: "Premium membuka seluruh materi dan paket ujian berbayar. Periksa menu Upgrade Premium untuk melihat pilihan paketnya.",
  },
];

export default function GuidePage() {
  const navigate = useNavigate();
  const openTour = () => {
    // Tulis penanda pemutaran ulang SEBELUM pindah halaman: komponen
    // tur membacanya saat tiba di Overview. Mengandalkan event sesaat
    // saja tidak cukup karena permintaan bisa hilang saat navigasi.
    try {
      window.sessionStorage.setItem(
        WELCOME_TOUR_REPLAY_KEY,
        String(Date.now()),
      );
    } catch {
      // sessionStorage tidak tersedia: event di bawah jadi cadangan.
    }
    window.dispatchEvent(new Event(OPEN_WELCOME_TOUR_EVENT));
    navigate("/dashboard");
  };

  return (
    <div className="relative space-y-6 pb-8">
      <PageHeader
        title="Panduan GradeUp"
        description="Kenalan lagi dengan cara belajar di GradeUp, kapan saja kamu mau."
      />

      <Card className="rounded-3xl border-emerald-400/30 bg-gradient-to-br from-[#fdf6e3] to-emerald-50 p-6 dark:from-slate-900 dark:to-emerald-950/40 sm:p-8">
        <h2 className="text-xl font-black">Tur panduan langkah demi langkah</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
          Tujuh langkah singkat yang menyorot menu aslinya satu per satu:
          Materi Belajar, Persiapan TKA, Paket Ujian, Pusat Belajar,
          Pencapaian dan Papan Peringkat, sampai Upgrade Premium. Kamu akan
          diarahkan ke halaman Overview untuk memulai tur.
        </p>
        <Button className="mt-5 min-h-11 px-6" onClick={openTour}>
          Mulai Tur Panduan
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
