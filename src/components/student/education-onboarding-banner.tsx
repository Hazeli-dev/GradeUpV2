import { useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";
import { toast } from "sonner";

import { EDUCATION_ONBOARDING_DONE_EVENT } from "@/constants";
import { supabase } from "@/lib/supabase";

const GRADES_BY_LEVEL: Record<string, number[]> = {
  SD: [1, 2, 3, 4, 5, 6],
  SMP: [7, 8, 9],
  SMA: [10, 11, 12],
  SMK: [10, 11, 12],
};

const LEVELS = [
  { value: "SD", label: "SD / MI" },
  { value: "SMP", label: "SMP / MTs" },
  { value: "SMA", label: "SMA / MA" },
  { value: "SMK", label: "SMK" },
];

const SNOOZE_MS = 2 * 24 * 60 * 60 * 1000;

function snoozeKey(userId: string): string {
  return `gradeup-education-onboarding-snooze:${userId}`;
}

function isSnoozed(userId: string): boolean {
  try {
    const raw = window.localStorage.getItem(snoozeKey(userId));
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

/**
 * Ajakan onboarding melengkapi jenjang/kelas untuk siswa yang
 * datanya masih kosong. Data ini benar-benar dipakai sekarang:
 * filter awal Materi Belajar + Paket Ujian mengikuti profil, dan
 * pengumuman ber-target jenjang/kelas hanya sampai ke siswa yang
 * datanya terisi.
 *
 * - Sudah terisi / admin / sedang ditunda ("Nanti saja", 2 hari)
 *   -> tidak tampil.
 * - Banner lain (maintenance, promo 100 pertama, pengingat
 *   Premium) sedang tampil -> ajakan ini menunggu banner itu
 *   ditutup/hilang pada kunjungan yang sama agar tidak bertumpuk.
 *   (Dulu menunggu kunjungan berikutnya: penerima promo 100
 *   pertama tidak pernah melihat ajakan ini pada kunjungan
 *   pertamanya, dan 51 dari 61 siswa jenjangnya masih kosong.)
 * - Tersimpan -> hilang permanen (data tampil di Pengaturan).
 */
export function EducationOnboardingBanner() {
  const [userId, setUserId] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [level, setLevel] = useState("");
  const [grade, setGrade] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let observer: MutationObserver | null = null;
    let settleTimer: number | undefined;

    async function load() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user || cancelled) return;

        const { data: profile, error } = await supabase
          .from("profiles")
          .select("role, education_level, grade")
          .eq("id", session.user.id)
          .maybeSingle();

        if (cancelled || error || !profile) return;
        if (profile.role !== "student") return;
        if (profile.education_level && profile.grade != null) return;
        if (isSnoozed(session.user.id)) return;

        if (profile.education_level) {
          setLevel(profile.education_level);
        }
        setUserId(session.user.id);

        // Tunggu banner lain selesai dimuat agar tidak bertumpuk,
        // tetapi tetap pantau: begitu banner lain ditutup/hilang
        // (mis. pemberitahuan promo 100 pertama ditutup siswa),
        // ajakan onboarding tampil pada kunjungan yang sama.
        let settled = false;
        const decide = () => {
          if (cancelled || !settled) return;
          const otherBanner = document.querySelector(
            '[data-gradeup-top-banner="other"]',
          );
          if (!otherBanner) {
            setVisible(true);
            observer?.disconnect();
            observer = null;
          }
        };

        observer = new MutationObserver(decide);
        observer.observe(document.body, {
          childList: true,
          subtree: true,
        });
        settleTimer = window.setTimeout(() => {
          settled = true;
          decide();
        }, 1200);
      } catch (error) {
        console.error("Gagal memuat status onboarding jenjang:", error);
      }
    }

    void load();
    return () => {
      cancelled = true;
      observer?.disconnect();
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, []);

  if (!visible || !userId) return null;

  const grades = GRADES_BY_LEVEL[level] ?? [];
  const canSave = Boolean(level) && grade != null && !saving;

  async function handleSave() {
    if (!userId || !level || grade == null) return;
    if (!GRADES_BY_LEVEL[level]?.includes(grade)) {
      toast.error("Kombinasi jenjang dan kelas tidak valid.");
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ education_level: level, grade })
        .eq("id", userId);

      if (error) throw error;

      try {
        window.localStorage.removeItem(snoozeKey(userId));
      } catch {
        // Penanda lokal gagal dibersihkan tidak menghalangi.
      }
      toast.success(
        `Tersimpan: ${level} kelas ${grade}. Materi dan ujian kini mengikuti kelasmu.`,
      );
      setVisible(false);
      // Tur panduan siswa baru menunggu onboarding ini selesai.
      window.dispatchEvent(new Event(EDUCATION_ONBOARDING_DONE_EVENT));
      // Muat ulang agar filter/rekomendasi halaman yang sedang
      // dibuka langsung mengikuti kelas yang baru disimpan
      // (sebelumnya toast menjanjikan, tampilan belum berubah).
      window.setTimeout(() => window.location.reload(), 600);
    } catch (error) {
      console.error("Gagal menyimpan jenjang/kelas:", error);
      toast.error("Gagal menyimpan. Coba lagi sebentar lagi.");
    } finally {
      setSaving(false);
    }
  }

  function handleSnooze() {
    if (!userId) return;
    try {
      window.localStorage.setItem(
        snoozeKey(userId),
        String(Date.now() + SNOOZE_MS),
      );
    } catch {
      // localStorage tidak tersedia: sembunyikan sesi ini saja.
    }
    setVisible(false);
    window.dispatchEvent(new Event(EDUCATION_ONBOARDING_DONE_EVENT));
  }

  const chipClass = (active: boolean) =>
    `rounded-full border px-3.5 py-1.5 text-sm font-bold transition ${
      active
        ? "border-teal-700 bg-teal-700 text-white shadow-sm dark:border-emerald-400 dark:bg-emerald-400 dark:text-emerald-950"
        : "border-emerald-300 bg-white/80 text-teal-900 hover:border-teal-600 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100 dark:hover:bg-emerald-900"
    }`;

  return (
    <div
      role="status"
      data-gradeup-education-onboarding="true"
      className="border-b border-emerald-200 bg-gradient-to-r from-emerald-100 via-[#fdf6e3] to-emerald-100 px-4 py-4 shadow-sm dark:border-emerald-900 dark:from-emerald-950 dark:via-emerald-900/70 dark:to-emerald-950"
    >
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-3 text-center">
        <p className="flex items-center gap-2 text-base font-black text-teal-950 dark:text-emerald-50">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-md shadow-teal-700/25 dark:bg-emerald-400 dark:text-emerald-950">
            <GraduationCap className="h-5 w-5" />
          </span>
          Kamu kelas berapa?
        </p>
        <p className="max-w-2xl text-sm leading-6 text-slate-700 dark:text-emerald-100/90">
          Lengkapi jenjang dan kelasmu supaya materi, paket ujian, dan
          pengumuman yang tampil sesuai dengan kelasmu.
        </p>

        <div
          className="flex flex-wrap items-center justify-center gap-2"
          role="group"
          aria-label="Pilih jenjang"
        >
          {LEVELS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => {
                setLevel(item.value);
                setGrade(null);
              }}
              className={chipClass(level === item.value)}
              aria-pressed={level === item.value}
            >
              {item.label}
            </button>
          ))}
        </div>

        {grades.length > 0 && (
          <div
            className="flex flex-wrap items-center justify-center gap-2"
            role="group"
            aria-label="Pilih kelas"
          >
            {grades.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setGrade(item)}
                className={chipClass(grade === item)}
                aria-pressed={grade === item}
              >
                Kelas {item}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!canSave}
            className="inline-flex h-10 items-center rounded-xl bg-teal-700 px-5 text-sm font-bold text-white shadow-lg shadow-teal-700/20 transition enabled:hover:-translate-y-0.5 enabled:hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-emerald-500 dark:text-slate-950 dark:enabled:hover:bg-emerald-400"
          >
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
          <button
            type="button"
            onClick={handleSnooze}
            className="text-sm font-bold text-teal-800 underline-offset-4 transition hover:underline dark:text-emerald-200"
          >
            Nanti saja
          </button>
        </div>
      </div>
    </div>
  );
}
