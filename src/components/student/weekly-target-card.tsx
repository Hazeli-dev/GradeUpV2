import { useEffect, useState } from "react";
import { CheckCircle2, Pencil, Target } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/lib/supabase";

/**
 * Target belajar mingguan di Overview.
 * Progres nyata dari RPC get_my_weekly_target (pelajaran selesai
 * learning_activities + ujian selesai exam_attempts, minggu
 * Senin-Minggu Asia/Jakarta). Pilihan target tersimpan di
 * profiles.weekly_target dan berlaku minggu berjalan.
 * Tanpa XP baru. RPC gagal/belum diterapkan -> pesan jujur.
 */

interface WeeklyTarget {
  target: number | null;
  week_start: string;
  week_end: string;
  days_left: number;
  lessons_this_week: number;
  exams_this_week: number;
  total_this_week: number;
  total_last_week: number;
}

const PRESETS = [
  { label: "Santai", value: 3 },
  { label: "Rutin", value: 5 },
  { label: "Semangat", value: 10 },
  { label: "Juara", value: 15 },
];

const headingText = "text-slate-950 dark:text-white";

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00+07:00`);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function WeeklyTargetCard() {
  const [data, setData] = useState<WeeklyTarget | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [custom, setCustom] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const { data: result, error } = await supabase.rpc(
      "get_my_weekly_target",
    );
    if (error || !result) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setData(result as WeeklyTarget);
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveTarget(value: number) {
    if (!Number.isInteger(value) || value < 1 || value > 50) {
      toast.error("Target harus antara 1 sampai 50 aktivitas per minggu.");
      return;
    }
    setSaving(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) throw new Error("Sesi tidak ditemukan");

      const { error } = await supabase
        .from("profiles")
        .update({ weekly_target: value })
        .eq("id", session.user.id);
      if (error) throw error;

      toast.success(
        `Target mingguanmu ${value} aktivitas. Berlaku mulai minggu ini, semangat!`,
      );
      setEditing(false);
      setCustom("");
      await load();
    } catch {
      toast.error("Target belum bisa disimpan. Coba lagi sebentar ya.");
    } finally {
      setSaving(false);
    }
  }

  if (failed) {
    return (
      <Card className="card-premium">
        <CardHeader className="pb-2">
          <CardTitle
            className={`flex items-center gap-2 text-lg font-extrabold tracking-tight ${headingText}`}
          >
            <Target className="h-5 w-5 text-teal-700 dark:text-emerald-300" />
            Target Belajar Mingguan
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Target mingguan belum bisa dimuat saat ini.
          </p>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Coba Lagi
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const target = data.target;
  const done = data.total_this_week;
  const reached = target != null && done >= target;
  const percent =
    target != null && target > 0
      ? Math.min(100, Math.round((done / target) * 100))
      : 0;
  const showChooser = target == null || editing;

  return (
    <Card className="card-premium">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-[3px] rounded-full bg-gradient-to-r from-transparent via-teal-400/70 to-transparent"
      />
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <div>
          <CardTitle
            className={`flex items-center gap-2 text-lg font-extrabold tracking-tight ${headingText}`}
          >
            <Target className="h-5 w-5 text-teal-700 dark:text-emerald-300" />
            Target Belajar Mingguan
          </CardTitle>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {formatDate(data.week_start)} – {formatDate(data.week_end)} ·
            pelajaran selesai + ujian selesai
          </p>
        </div>
        {target != null && !editing && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => setEditing(true)}
          >
            <Pencil className="h-3.5 w-3.5" />
            Ubah
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {target != null && !editing && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <p className={`text-3xl font-black ${headingText}`}>
                {done}
                <span className="text-base font-bold text-slate-500 dark:text-slate-400">
                  {" "}
                  dari {target} aktivitas
                </span>
              </p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {data.lessons_this_week} pelajaran · {data.exams_this_week}{" "}
                ujian
              </p>
            </div>
            <Progress value={percent} className="h-3" />
            {reached ? (
              <p className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                Target minggu ini tercapai. Hebat, pertahankan ritmemu!
              </p>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Tinggal {target - done} aktivitas lagi
                {data.days_left > 0
                  ? `, masih ada ${data.days_left} hari sampai Minggu. Kamu bisa!`
                  : ", hari ini hari terakhir minggu ini. Ayo selesaikan!"}
              </p>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Minggu lalu kamu menyelesaikan {data.total_last_week} aktivitas
              {data.total_last_week >= target
                ? " — target tercapai juga minggu lalu."
                : "."}
            </p>
          </>
        )}

        {showChooser && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {target == null
                ? `Minggu ini kamu sudah menyelesaikan ${done} aktivitas. Mau pasang target berapa aktivitas per minggu?`
                : "Pilih target baru — langsung berlaku untuk minggu ini."}
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <Button
                  key={preset.value}
                  variant={target === preset.value ? "default" : "outline"}
                  size="sm"
                  disabled={saving}
                  onClick={() => void saveTarget(preset.value)}
                >
                  {preset.label} · {preset.value}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="number"
                min={1}
                max={50}
                inputMode="numeric"
                placeholder="Angka sendiri (1–50)"
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                className="w-48"
              />
              <Button
                size="sm"
                disabled={saving || custom.trim() === ""}
                onClick={() => void saveTarget(Number(custom))}
              >
                Simpan Target
              </Button>
              {editing && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => setEditing(false)}
                >
                  Batal
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
