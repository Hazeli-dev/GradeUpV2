// ============================================================
// TkaBanner — kartu ajakan Persiapan TKA di dashboard siswa.
// Tampil untuk semua siswa; jenjang portal mengikuti profil
// (SD kelas 6, SMP kelas 9, SMA kelas 12; profil belum terisi
// diarahkan ke SD dan bisa berganti jenjang di dalam portal).
// Dipasang di overview-page, tepat setelah ClassRecommendations.
// ============================================================

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { GraduationCap, ChevronRight, BookOpen, PenLine, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/lib/supabase";
import {
  getTkaJenjang,
  getTkaSubjects,
  hitungStatistikPortalTka,
  tkaJenjangPath,
  type TkaJenjang,
} from "@/data/tka/topics";

export function TkaBanner() {
  const [visible, setVisible] = useState(false);
  const [jenjang, setJenjang] = useState<TkaJenjang>("sd");
  // Statistik portal jenjang siswa — dihitung dari registry topik.
  const statistik = hitungStatistikPortalTka(jenjang);
  const jumlahTopik = statistik.jumlahTopik;
  const jumlahSetLatihan = statistik.jumlahSetLatihan;
  const jumlahTryout = statistik.jumlahTryout;
  const jumlahMapel = getTkaSubjects(jenjang).length;

  useEffect(() => {
    let active = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active || !data.user) return;
        return supabase
          .from("profiles")
          .select("education_level, grade")
          .eq("id", data.user.id)
          .maybeSingle();
      })
      .then((result) => {
        if (!active || !result?.data) {
          // Profil belum terbaca: tampilkan saja (jalur tetap mudah ditemukan).
          setVisible(true);
          return;
        }
        const level = String(result.data.education_level ?? "").toUpperCase();
        const grade = result.data.grade as number | null;
        // Jenjang portal mengikuti profil: kelas 9/SMP -> SMP,
        // kelas 12/SMA/SMK -> SMA, selain itu SD.
        if (grade === 12 || level === "SMA" || level === "MA" || level === "SMK") {
          setJenjang("sma");
        } else if (grade === 9 || level === "SMP" || level === "MTS") {
          setJenjang("smp");
        } else {
          setJenjang("sd");
        }
        setVisible(true);
      })
      .catch(() => {
        if (active) setVisible(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!visible) return null;

  return (
    <Card className="relative overflow-hidden rounded-3xl border border-emerald-300/60 bg-gradient-to-r from-emerald-100/90 via-white to-amber-50/80 shadow-[0_14px_40px_-26px_rgba(15,118,110,0.45)] dark:border-emerald-800/50 dark:from-emerald-950/60 dark:via-slate-900/85 dark:to-slate-900/85">
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-4 left-0 w-1.5 rounded-r-full bg-gradient-to-b from-teal-600 to-emerald-400" />
      <CardContent className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-700 to-emerald-500 text-white shadow-md shadow-teal-700/25 dark:from-emerald-500 dark:to-teal-400 dark:text-slate-950">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-teal-700 dark:text-emerald-300">
              Persiapan TKA · {getTkaJenjang(jenjang).labelLengkap}
            </p>
            <h2 className="mt-0.5 text-base font-extrabold tracking-tight sm:text-lg">
              Siap menghadapi Tes Kemampuan Akademik?
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1"><BookOpen className="h-3.5 w-3.5 text-teal-600 dark:text-emerald-400" /> {jumlahTopik} topik · {jumlahMapel} mata pelajaran</span>
              <span className="inline-flex items-center gap-1"><PenLine className="h-3.5 w-3.5 text-teal-600 dark:text-emerald-400" /> {jumlahSetLatihan} set latihan · 15 soal</span>
              <span className="inline-flex items-center gap-1"><Trophy className="h-3.5 w-3.5 text-teal-600 dark:text-emerald-400" /> {jumlahTryout} tryout · 75 menit</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">1 latihan + 1 tryout gratis per mata pelajaran</span>
            </p>
          </div>
        </div>
        <Button asChild className="shrink-0 gap-2">
          <Link to={tkaJenjangPath(jenjang)}>
            Buka Portal TKA <ChevronRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
