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
 * hero hijau tua, target belajar mingguan, streak, rekomendasi kelas,
 * serta XP dan badge.
 */
export function DashboardPreview() {
  return (
    <section
      aria-labelledby="dashboard-preview-title"
      className="relative isolate overflow-hidden bg-gradient-to-b from-[#d3eddf] via-[#eaf6ef] to-[#d3eddf] py-20 dark:from-[#0c2418] dark:via-[#0d2116] dark:to-[#0c2418] sm:py-28"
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
          <div className="overflow-hidden rounded-[1.75rem] border border-emerald-100 bg-[#f3faf5] shadow-[0_40px_100px_-40px_rgba(6,78,59,0.45)] dark:border-emerald-900/40 dark:bg-slate-900">
            <div className="grid sm:grid-cols-[150px_1fr]">
              {/* Sidebar mini hijau tua, seperti dashboard asli */}
              <div
                aria-hidden="true"
                className="hidden bg-[#0f3d29] p-4 text-emerald-50 sm:block"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400 text-[#0f3d29]">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-extrabold tracking-wide">
                    GradeUp
                  </span>
                </div>
                <ul className="mt-6 space-y-1 text-xs font-semibold">
                  <li className="flex items-center gap-2 rounded-lg bg-white/15 px-2.5 py-2">
                    <LayoutDashboard className="h-4 w-4" /> Overview
                  </li>
                  <li className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-emerald-100/80">
                    <BookOpen className="h-4 w-4" /> Materi Belajar
                  </li>
                  <li className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-emerald-100/80">
                    <ClipboardList className="h-4 w-4" /> Paket Ujian
                  </li>
                  <li className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-emerald-100/80">
                    <Award className="h-4 w-4" /> Pencapaian
                  </li>
                </ul>
              </div>

              <div className="p-4 sm:p-6">
                {/* Hero Overview */}
                <div className="rounded-2xl bg-gradient-to-br from-[#0f3d29] to-[#14533a] p-5 text-white">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300">
                    Selamat belajar
                  </p>
                  <p className="mt-2 text-lg font-extrabold leading-snug sm:text-xl">
                    Lanjutkan langkah belajarmu hari ini
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5">
                      <Flame className="h-3.5 w-3.5 text-amber-300" />
                      Streak 4 hari
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                      1.250 XP · Level 3
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5">
                      <Trophy className="h-3.5 w-3.5 text-amber-300" />
                      3 badge terbuka
                    </span>
                  </div>
                </div>

                {/* Target belajar mingguan */}
                <div className="mt-4 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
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
                    <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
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
                    <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300">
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
