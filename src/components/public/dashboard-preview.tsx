import {
  Award,
  BookOpen,
  ClipboardList,
  Flame,
  GraduationCap,
  LayoutDashboard,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";

/**
 * Pratinjau visual dashboard siswa di beranda.
 *
 * Ini contoh tampilan (bukan tangkapan layar dan bukan data siswa nyata):
 * angka dan nama materi di bawah adalah contoh wajar yang diberi label
 * "Contoh tampilan dashboard siswa" agar pengunjung tidak mengira ini
 * data pribadi seseorang. Susunan kartunya mengikuti Overview siswa asli:
 * hero terang, target belajar mingguan, streak, rekomendasi kelas,
 * serta XP dan badge.
 */
export function DashboardPreview() {
  return (
    <section
      aria-labelledby="dashboard-preview-title"
      className="bg-white py-20 dark:bg-slate-950 sm:py-28"
    >
      <div className="container">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-teal-700 dark:text-emerald-300">
            Dashboard Siswa
          </p>
          <h2
            id="dashboard-preview-title"
            className="mt-3 text-[2rem] font-extrabold leading-[1.15] tracking-tight text-slate-900 dark:text-white sm:text-[2.5rem]"
          >
            Lihat ruang belajarmu setelah daftar
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300 sm:text-base">
            Target mingguan, streak belajar, rekomendasi materi sesuai kelas,
            XP, dan badge — semua terpantau dalam satu dashboard.
          </p>
        </div>

        <figure className="mx-auto mt-12 max-w-4xl">
          <div className="gu-ops-card overflow-hidden bg-[#f7fbf8] dark:bg-slate-900">
            <div className="grid sm:grid-cols-[150px_1fr]">
              {/* Sidebar mini terang, seperti dashboard asli */}
              <div
                aria-hidden="true"
                className="hidden border-r border-emerald-900/[0.08] bg-white p-4 dark:border-white/10 dark:bg-slate-900 sm:block"
              >
                <div className="flex items-center gap-2">
                  <span className="gu-icon-chip h-8 w-8">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-extrabold tracking-wide text-slate-950 dark:text-white">
                    GradeUp
                  </span>
                </div>
                <ul className="mt-6 space-y-1 text-xs font-semibold">
                  <li className="flex items-center gap-2 rounded-full bg-teal-700 px-2.5 py-2 text-white dark:bg-emerald-500 dark:text-slate-950">
                    <LayoutDashboard className="h-4 w-4" /> Overview
                  </li>
                  <li className="flex items-center gap-2 rounded-full px-2.5 py-2 text-slate-600 dark:text-slate-300">
                    <BookOpen className="h-4 w-4" /> Materi Belajar
                  </li>
                  <li className="flex items-center gap-2 rounded-full px-2.5 py-2 text-slate-600 dark:text-slate-300">
                    <ClipboardList className="h-4 w-4" /> Paket Ujian
                  </li>
                  <li className="flex items-center gap-2 rounded-full px-2.5 py-2 text-slate-600 dark:text-slate-300">
                    <Award className="h-4 w-4" /> Pencapaian
                  </li>
                </ul>
              </div>

              <div className="p-4 sm:p-6">
                {/* Hero Overview */}
                <div className="gu-ops-hero p-5">
                  <p className="gu-period-pill text-[10px] uppercase tracking-[0.14em]">
                    Selamat belajar
                  </p>
                  <p className="mt-3 text-lg font-extrabold leading-snug text-slate-950 dark:text-white sm:text-xl">
                    Lanjutkan langkah belajarmu hari ini
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
                    <span className="gu-period-pill gap-1.5 px-3 py-1.5 text-xs">
                      <Flame className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-300" />
                      Streak 4 hari
                    </span>
                    <span className="gu-period-pill gap-1.5 px-3 py-1.5 text-xs">
                      <Sparkles className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-300" />
                      1.250 XP · Level 3
                    </span>
                    <span className="gu-period-pill gap-1.5 px-3 py-1.5 text-xs">
                      <Trophy className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-300" />
                      3 badge terbuka
                    </span>
                  </div>
                </div>

                {/* Target belajar mingguan */}
                <div className="gu-ops-card mt-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                        <Target className="h-4 w-4 text-teal-700 dark:text-emerald-300" />
                        Target Belajar Mingguan
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Rutin · pelajaran selesai + ujian selesai
                      </p>
                    </div>
                    <p className="text-sm font-extrabold text-teal-700 dark:text-emerald-300">
                      3 dari 5
                    </p>
                  </div>
                  <div
                    role="img"
                    aria-label="Contoh progres target mingguan: 3 dari 5 aktivitas"
                    className="mt-4 h-2.5 overflow-hidden rounded-full bg-emerald-100 dark:bg-slate-700"
                  >
                    <div className="h-full w-3/5 rounded-full bg-gradient-to-r from-teal-600 to-emerald-500" />
                  </div>
                  <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    Tinggal 2 aktivitas lagi minggu ini. Kamu bisa!
                  </p>
                </div>

                {/* Rekomendasi kelas */}
                <div className="mt-4">
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Untuk Kelasmu
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="gu-ops-card p-4">
                      <span className="gu-icon-chip h-9 w-9">
                        <BookOpen className="h-5 w-5" />
                      </span>
                      <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                        Bilangan &amp; Operasi Hitung
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Materi sesuai jenjang dan kelasmu, lanjutkan dari
                        pelajaran terakhir.
                      </p>
                    </div>
                    <div className="gu-ops-card p-4">
                      <span className="gu-icon-chip h-9 w-9">
                        <ClipboardList className="h-5 w-5" />
                      </span>
                      <p className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                        Latihan &amp; Paket Ujian
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                        Kerjakan paket ujian kelasmu, lalu ulangi soal yang
                        masih salah.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <figcaption className="mt-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
            Contoh tampilan dashboard siswa — angka pada pratinjau ini adalah
            contoh, bukan data siswa nyata.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

export default DashboardPreview;
