import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  ClipboardList,
  Flame,
  GraduationCap,
  PartyPopper,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/**
 * Pop-up panduan langkah demi langkah untuk siswa baru daftar.
 *
 * Muncul sekali saat siswa baru pertama masuk dashboard: hanya akun
 * siswa berumur <= 7 hari yang belum pernah melihatnya (penanda
 * lokal per pengguna), jadi siswa lama tidak diganggu. Bisa dibuka
 * lagi kapan saja dari menu Panduan (event "gradeup:open-welcome-tour").
 * Dialog modal sopan, bisa ditutup/dilewati kapan saja, dan tidak
 * muncul lagi sesudah selesai/dilewati.
 */

const MAX_ACCOUNT_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const OPEN_WELCOME_TOUR_EVENT = "gradeup:open-welcome-tour";

function seenKey(userId: string) {
  return `gradeup-welcome-tour-seen-${userId}`;
}

interface TourProfile {
  name: string;
  educationFilled: boolean;
  educationLabel: string | null;
  isPromoRecipient: boolean;
  premiumUntil: string | null;
}

export function WelcomeTour() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<TourProfile | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const markSeen = useCallback((uid: string | null) => {
    if (!uid) return;
    try {
      window.localStorage.setItem(seenKey(uid), new Date().toISOString());
    } catch {
      // Penanda gagal disimpan: panduan mungkin muncul lagi, tidak fatal.
    }
  }, []);

  const close = useCallback(() => {
    markSeen(userId);
    setOpen(false);
    setStep(0);
  }, [markSeen, userId]);

  // Buka lagi dari menu Panduan.
  useEffect(() => {
    const handler = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_WELCOME_TOUR_EVENT, handler);
    return () => window.removeEventListener(OPEN_WELCOME_TOUR_EVENT, handler);
  }, []);

  // Kemunculan pertama untuk siswa baru.
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function check() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user || cancelled) return;
        setUserId(user.id);

        try {
          if (window.localStorage.getItem(seenKey(user.id))) return;
        } catch {
          // Lanjut tanpa penanda.
        }

        const { data } = await supabase
          .from("profiles")
          .select(
            "full_name, name, role, created_at, education_level, grade, is_premium, premium_until",
          )
          .eq("id", user.id)
          .maybeSingle();
        if (!data || cancelled) return;
        if (data.role !== "student") return;

        const createdAt = data.created_at
          ? new Date(data.created_at).getTime()
          : NaN;
        if (
          !Number.isFinite(createdAt) ||
          Date.now() - createdAt > MAX_ACCOUNT_AGE_MS
        ) {
          // Siswa lama: tandai agar tidak diperiksa terus, jangan ganggu.
          markSeen(user.id);
          return;
        }

        const { data: claim } = await supabase
          .from("first100_promo_claims")
          .select("premium_until")
          .eq("user_id", user.id)
          .maybeSingle();
        if (cancelled) return;

        setProfile({
          name: data.full_name || data.name || "",
          educationFilled: Boolean(data.education_level && data.grade),
          educationLabel:
            data.education_level && data.grade
              ? `Kelas ${data.grade} ${data.education_level}`
              : null,
          isPromoRecipient: Boolean(claim),
          premiumUntil: claim?.premium_until ?? data.premium_until ?? null,
        });

        timer = window.setTimeout(() => {
          if (!cancelled) setOpen(true);
        }, 700);
      } catch (error) {
        console.error("Gagal memeriksa panduan siswa baru:", error);
      }
    }

    void check();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [markSeen]);

  const premiumUntilLabel = profile?.premiumUntil
    ? new Date(profile.premiumUntil).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  const steps = [
    {
      icon: PartyPopper,
      title: profile?.name
        ? `Selamat datang di GradeUp, ${profile.name}!`
        : "Selamat datang di GradeUp!",
      body: profile?.isPromoRecipient
        ? `Kabar baik: kamu termasuk 100 pendaftar pertama, jadi Premium gratis 1 bulan sudah aktif di akunmu${premiumUntilLabel ? ` sampai ${premiumUntilLabel}` : ""}. Semua materi dan paket ujian bisa kamu buka. Yuk kenalan sebentar dengan GradeUp.`
        : "Senang kamu bergabung! Di GradeUp kamu bisa belajar materi terstruktur, latihan ujian, dan melihat perkembangan belajarmu. Yuk kenalan sebentar, hanya lima langkah singkat.",
    },
    {
      icon: GraduationCap,
      title: "Lengkapi jenjang dan kelasmu",
      body: profile?.educationFilled
        ? `Kelasmu sudah terisi: ${profile.educationLabel}. Bagus! Materi, paket ujian, dan pengumuman akan disesuaikan dengan kelasmu.`
        : "Supaya materi dan ujian yang tampil sesuai kelasmu, lengkapi jenjang dan kelas lewat ajakan \"Kamu kelas berapa?\" yang muncul di dashboard sesudah panduan ini. Cukup sekali isi.",
    },
    {
      icon: BookOpen,
      title: "Materi sesuai kelasmu",
      body: "Di halaman Overview ada bagian \"Untuk Kelasmu\" berisi rekomendasi materi dan paket ujian sesuai jenjang dan kelasmu. Mulai dari sana supaya tidak bingung memilih.",
    },
    {
      icon: ClipboardList,
      title: "Kerjakan ujian, ulangi yang salah",
      body: "Latih kemampuanmu di menu Paket Ujian. Soal yang pernah kamu jawab salah bisa dilatih lagi di Hasil Belajar lewat menu \"Ulangi Soal yang Salah\", lengkap dengan pembahasan, sampai tuntas.",
    },
    {
      icon: Trophy,
      title: "Kumpulkan XP, badge, dan streak",
      body: "Setiap belajar dan ujian memberimu XP. Kumpulkan badge pencapaian dan jaga streak belajar harianmu agar tetap menyala. Selamat belajar, kamu pasti bisa!",
    },
  ];

  const current = steps[step];
  const Icon = current.icon;
  const isLast = step === steps.length - 1;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) close();
      }}
    >
      <DialogContent className="border-emerald-900/10 bg-gradient-to-b from-[#fdf6e3] to-emerald-50 dark:border-emerald-400/10 dark:from-slate-900 dark:to-[#0a1f1b] sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29]">
            <Icon className="h-8 w-8" />
          </div>
          <DialogTitle className="pt-2 text-center text-xl font-black">
            {current.title}
          </DialogTitle>
          <DialogDescription className="text-center text-sm leading-7">
            {current.body}
          </DialogDescription>
        </DialogHeader>

        {step === 3 && (
          <p className="flex items-center justify-center gap-2 text-xs font-semibold text-teal-800 dark:text-emerald-300">
            <RotateCcw className="h-4 w-4" />
            Hasil Belajar → Ulangi Soal yang Salah
          </p>
        )}
        {step === 4 && (
          <p className="flex items-center justify-center gap-2 text-xs font-semibold text-teal-800 dark:text-emerald-300">
            <Flame className="h-4 w-4" />
            Belajar sedikit setiap hari lebih baik daripada jarang tapi lama.
            <Sparkles className="h-4 w-4" />
          </p>
        )}

        <div
          className="flex items-center justify-center gap-2"
          aria-label={`Langkah ${step + 1} dari ${steps.length}`}
        >
          {steps.map((item, itemIndex) => (
            <span
              key={item.title}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                itemIndex === step
                  ? "w-8 bg-teal-700 dark:bg-emerald-400"
                  : "w-2 bg-emerald-200 dark:bg-emerald-900",
              )}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={close}>
            Lewati
          </Button>
          <div className="flex gap-2">
            {step > 0 && (
              <Button variant="outline" onClick={() => setStep(step - 1)}>
                Kembali
              </Button>
            )}
            <Button
              onClick={() => (isLast ? close() : setStep(step + 1))}
            >
              {isLast ? "Mulai Belajar" : "Lanjut"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
