import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Gift,
  RefreshCw,
} from "lucide-react";
import { Link } from "react-router-dom";

import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Panel ringkas Promo 100 Pertama + Pengingat Premium +
// Pengingat Belajar di Overview admin (dekat Status Sistem).
// Hanya membaca: promo dari get_first100_promo_status(5, 0),
// pengingat Premium dari get_premium_reminder_status(),
// pengingat belajar dari get_learning_reminder_status() —
// semuanya admin-only.
// Nama saja yang ditampilkan, tanpa email/token/secret.
// Gagal muat satu bagian tidak menyembunyikan bagian lain.

interface PromoRecipient {
  display_name: string;
  claimed_at: string;
  premium_until: string;
}

interface Phase2Recipient {
  kind: "signup" | "referral" | "referrer_reward";
  display_name: string;
  registered_at: string | null;
  event_at: string | null;
  days: number;
  inviter_name: string | null;
  referred_name: string | null;
  // Masa promo penerima: "phase2" untuk fase 2, "legacy"
  // untuk hadiah pengundang masa promo 100.
  campaign?: string | null;
}

interface Phase2Status {
  enabled: boolean;
  invited_days: number;
  referrer_days: number;
  signup_days?: number;
  ends_at?: string | null;
  signup_recipients?: number;
  referral_invited_recipients?: number;
  referral_total_all?: number;
  referral_phase2_total?: number;
  referral_before_phase2?: number;
  referrer_rewards?: number;
  recent_recipients_total?: number;
  recent_recipients?: Phase2Recipient[];
}

interface PromoStatus {
  enabled: boolean;
  quota: number;
  days: number;
  started_at: string | null;
  claimed: number;
  remaining: number;
  recipients: PromoRecipient[];
}

interface DueStudent {
  display_name: string;
  premium_until: string;
  days_left: number;
}

interface ReminderStatus {
  sent_last_30_days: number;
  sent_by_stage_last_30_days?: {
    h7: number;
    h3: number;
    h1: number;
    expired: number;
  };
  last_sent_at: string | null;
  failed: number;
  failed_retryable?: number;
  failed_exhausted?: number;
  claimed_pending?: number;
  due_next_7_days: number;
  due_next_7_days_list?: DueStudent[];
  cron?: {
    schedule: string;
    active: boolean;
    last_run_at: string | null;
    last_status: string | null;
  } | null;
}

interface LearningReminderStatus {
  sent_this_week: number;
  failed_this_week: number;
  sent_last_30_days: number;
  last_sent_at: string | null;
  claimed_today: number;
  daily_cap: number;
  students_enabled_with_target: number;
  cron?: {
    schedule: string;
    active: boolean;
    last_run_at: string | null;
    last_status: string | null;
  } | null;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return (
    date.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }) + " WIB"
  );
}

// Cron pengingat berjalan 02.00 UTC = 09.00 WIB setiap hari.
function nextCronLabel(schedule: string | undefined): string | null {
  if (schedule !== "0 2 * * *") return null;
  const jakartaHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Jakarta",
    }).format(new Date()),
  );
  return jakartaHour < 9
    ? "berikutnya hari ini 09.00 WIB"
    : "berikutnya besok 09.00 WIB";
}

const STAGE_LABELS: Array<{ key: "h7" | "h3" | "h1" | "expired"; label: string }> = [
  { key: "h7", label: "H-7" },
  { key: "h3", label: "H-3" },
  { key: "h1", label: "H-1" },
  { key: "expired", label: "Hari berakhir" },
];

export function PremiumPromoStatusPanel() {
  const [promo, setPromo] = useState<PromoStatus | null>(null);
  const [phase2, setPhase2] = useState<Phase2Status | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [reminder, setReminder] = useState<ReminderStatus | null>(null);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [learning, setLearning] =
    useState<LearningReminderStatus | null>(null);
  const [learningError, setLearningError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [promoRes, reminderRes, learningRes, phase2Res] =
      await Promise.all([
        supabase.rpc("get_first100_promo_status", { p_limit: 5, p_offset: 0 }),
        supabase.rpc("get_premium_reminder_status"),
        supabase.rpc("get_learning_reminder_status"),
        supabase.rpc("get_referral_phase2_admin_status"),
      ]);

    if (!phase2Res.error && phase2Res.data) {
      setPhase2(phase2Res.data as Phase2Status);
    } else {
      const fallback = await supabase.rpc("get_referral_phase2_status");
      setPhase2(
        fallback.data ? (fallback.data as Phase2Status) : null,
      );
    }

    if (promoRes.error) {
      setPromo(null);
      setPromoError(`Gagal memuat status promo: ${promoRes.error.message}`);
    } else {
      setPromo(promoRes.data as PromoStatus);
      setPromoError(null);
    }

    if (reminderRes.error) {
      setReminder(null);
      setReminderError(
        `Gagal memuat status pengingat: ${reminderRes.error.message}`,
      );
    } else {
      setReminder(reminderRes.data as ReminderStatus);
      setReminderError(null);
    }
    if (learningRes.error) {
      setLearning(null);
      setLearningError(
        `Gagal memuat status pengingat belajar: ${learningRes.error.message}`,
      );
    } else {
      setLearning(learningRes.data as LearningReminderStatus);
      setLearningError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const quotaPercent =
    promo && promo.quota > 0
      ? Math.min(100, Math.round((promo.claimed / promo.quota) * 100))
      : 0;
  const cronNext = nextCronLabel(reminder?.cron?.schedule);
  const recipientsTotal =
    phase2?.recent_recipients_total ??
    (phase2?.signup_recipients ?? 0) +
      (phase2?.referral_invited_recipients ?? 0) +
      (phase2?.referrer_rewards ?? 0);

  const renderPhase2Recipient = (recipient: Phase2Recipient, index: number) => (
    <li
      key={`${recipient.kind}-${recipient.event_at ?? index}-${index}`}
      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl bg-white/80 px-3 py-2 dark:bg-emerald-900/40"
    >
      <span className="min-w-0">
        <span className="break-words font-semibold">{recipient.display_name}</span>
        <span className="block text-xs text-slate-500 dark:text-slate-300">
          {recipient.kind === "referrer_reward"
            ? `Hadiah cair ${formatDate(recipient.event_at)}${recipient.campaign !== "phase2" ? " · masa promo 100" : ""}${recipient.referred_name ? ` · teman: ${recipient.referred_name}` : ""}`
            : `Daftar ${formatDate(recipient.registered_at)}${recipient.kind === "referral" && recipient.inviter_name ? ` · diajak ${recipient.inviter_name}` : ""}`}
        </span>
      </span>
      <span
        className={
          recipient.kind === "referral"
            ? "shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200"
            : recipient.kind === "referrer_reward"
              ? "shrink-0 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-800 dark:bg-sky-950 dark:text-sky-200"
              : "shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
        }
      >
        {recipient.kind === "referral"
          ? `Referral ${recipient.days} hari`
          : recipient.kind === "referrer_reward"
            ? `Hadiah pengundang ${recipient.days} hari`
            : `Tanpa referral ${recipient.days} hari`}
      </span>
    </li>
  );

  const renderDueStudent = (student: DueStudent, index: number) => (
    <li
      key={`${student.premium_until}-${index}`}
      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1"
    >
      <span className="min-w-0 break-words font-medium">{student.display_name}</span>
      <span className="shrink-0 text-slate-500">
        berakhir {formatDate(student.premium_until)} (
        {student.days_left === 0 ? "hari ini" : `${student.days_left} hari lagi`})
      </span>
    </li>
  );

  return (
    <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-bold">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
            <BellRing className="h-4 w-4" />
          </span>
          Promo &amp; Pengingat
        </CardTitle>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
          className="gap-2 rounded-xl"
        >
          <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          Muat Ulang
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* PROMO 100 PERTAMA */}
        <section aria-label="Status promo 100 pendaftar pertama">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-teal-700 dark:text-emerald-300" />
            <h3 className="text-sm font-bold">Promo 100 Pendaftar Pertama</h3>
            {promo ? (
              <Badge
                variant={
                  promo.remaining <= 0
                    ? "muted"
                    : promo.enabled
                      ? "success"
                      : "muted"
                }
              >
                {promo.remaining <= 0
                  ? "Selesai — Kuota Habis"
                  : promo.enabled
                    ? "Aktif"
                    : "Nonaktif"}
              </Badge>
            ) : null}
          </div>

          {promoError ? (
            <p className="mt-3 flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {promoError}
            </p>
          ) : !promo ? (
            <p className="mt-3 text-sm text-slate-500">Memuat status promo…</p>
          ) : (
            <>
              <p className="mt-3 text-2xl font-extrabold">
                {promo.claimed} dari {promo.quota}
                <span className="ml-2 text-sm font-semibold text-slate-500">
                  terpakai · sisa {promo.remaining} kuota · Premium gratis{" "}
                  {promo.days} hari
                </span>
              </p>
              <div
                className="mt-2 h-2.5 overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950"
                role="progressbar"
                aria-valuenow={quotaPercent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${quotaPercent}%` }}
                />
              </div>
              {promo.remaining > 0 &&
              promo.remaining <= 10 &&
              promo.enabled ? (
                <p className="mt-2 flex items-start gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  Kuota promo hampir habis — hentikan caption promo sebelum
                  kuota benar-benar habis.
                </p>
              ) : null}
              {phase2?.enabled ? (
                <div className="mt-4 rounded-2xl bg-emerald-50 p-4 text-sm dark:bg-emerald-950/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold">Fase 2 berjalan</p>
                    {phase2.ends_at ? (
                      <span className="rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                        s.d. {formatDate(phase2.ends_at)}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-white/80 px-3 py-1.5 dark:bg-emerald-900/40">
                      Tanpa referral {phase2.signup_days ?? 7} hari
                    </span>
                    <span className="rounded-full bg-white/80 px-3 py-1.5 dark:bg-emerald-900/40">
                      Lewat referral {phase2.invited_days} hari, tidak ditumpuk
                    </span>
                    <span className="rounded-full bg-white/80 px-3 py-1.5 dark:bg-emerald-900/40">
                      Pengundang {phase2.referrer_days} hari sesudah temannya isi kelas + 1 paket ujian pertama
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-white/80 px-2 py-3 dark:bg-emerald-900/40">
                      <p className="text-xl font-extrabold leading-none">
                        {phase2.signup_recipients ?? 0}
                      </p>
                      <p className="mt-1 text-xs font-medium leading-tight text-slate-500 dark:text-slate-300">
                        tanpa referral
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 px-2 py-3 dark:bg-emerald-900/40">
                      <p className="text-xl font-extrabold leading-none">
                        {phase2.referral_invited_recipients ?? 0}
                      </p>
                      <p className="mt-1 text-xs font-medium leading-tight text-slate-500 dark:text-slate-300">
                        lewat referral fase 2
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 px-2 py-3 dark:bg-emerald-900/40">
                      <p className="text-xl font-extrabold leading-none">
                        {phase2.referrer_rewards ?? 0}
                      </p>
                      <p className="mt-1 text-xs font-medium leading-tight text-slate-500 dark:text-slate-300">
                        hadiah pengundang cair
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Total pendaftar lewat referral:{" "}
                    <strong>{phase2.referral_total_all ?? 0}</strong>{" "}
                    (fase 2: {phase2.referral_phase2_total ?? 0} · sebelum
                    fase 2: {phase2.referral_before_phase2 ?? 0}) — sama
                    dengan Total Referral di Laporan.
                  </p>

                  <h4 className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Penerima promo terakhir
                  </h4>
                  {!phase2.recent_recipients ||
                  phase2.recent_recipients.length === 0 ? (
                    <p className="mt-2 text-slate-500">
                      Belum ada penerima promo. Pendaftar berikutnya akan
                      tampil di sini beserta jenisnya.
                    </p>
                  ) : (
                    <>
                      <ul className="mt-2 space-y-2">
                        {phase2.recent_recipients
                          .slice(0, 5)
                          .map(renderPhase2Recipient)}
                      </ul>
                      {phase2.recent_recipients.length > 5 ? (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-sm font-semibold text-teal-700 dark:text-emerald-300">
                            Lihat {phase2.recent_recipients.length - 5} dari{" "}
                            {recipientsTotal} penerima
                          </summary>
                          <ul className="mt-2 space-y-2">
                            {phase2.recent_recipients
                              .slice(5)
                              .map((recipient, index) =>
                                renderPhase2Recipient(recipient, index + 5),
                              )}
                          </ul>
                        </details>
                      ) : null}
                      {recipientsTotal > phase2.recent_recipients.length ? (
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">
                          Daftar menampilkan {phase2.recent_recipients.length}{" "}
                          penerima terakhir dari {recipientsTotal} penerima
                          promo.
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-teal-700 dark:text-emerald-300">
                  Penerima promo 100 terakhir
                </summary>
              {promo.recipients.length === 0 ? (
                <p className="mt-1 text-sm text-slate-500">
                  Belum ada penerima promo.
                </p>
              ) : (
                <ul className="mt-1 space-y-1 text-sm">
                  {promo.recipients.map((recipient, index) => (
                    <li
                      key={`${recipient.claimed_at}-${index}`}
                      className="flex items-baseline justify-between gap-3"
                    >
                      <span className="font-medium">{recipient.display_name}</span>
                      <span className="shrink-0 text-slate-500">
                        {formatDate(recipient.claimed_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              </details>
              <Link
                to="/admin/promos"
                className="mt-3 inline-block text-sm font-semibold text-teal-700 underline-offset-2 hover:underline dark:text-emerald-300"
              >
                Kelola promo
              </Link>
            </>
          )}
        </section>

        <div className="grid gap-6 border-t border-slate-100 pt-6 dark:border-slate-800 lg:grid-cols-2">
        {/* PENGGINAT PREMIUM */}
        <section aria-label="Status pengingat Premium">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-teal-700 dark:text-emerald-300" />
            <h3 className="text-sm font-bold">Pengingat Premium</h3>
            {reminder?.cron ? (
              <Badge variant={reminder.cron.active ? "success" : "danger"}>
                {reminder.cron.active ? "Aktif" : "Tidak aktif"}
              </Badge>
            ) : null}
          </div>

          {reminderError ? (
            <p className="mt-3 flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {reminderError}
            </p>
          ) : !reminder ? (
            <p className="mt-3 text-sm text-slate-500">
              Memuat status pengingat…
            </p>
          ) : (
            <>
              <p className="mt-3 text-4xl font-extrabold leading-none">
                {reminder.due_next_7_days}
                <span className="ml-2 text-sm font-semibold text-slate-500">
                  siswa Premium berakhir dalam 7 hari
                </span>
              </p>
              <p className="mt-2 text-sm text-slate-500">
                {reminder.sent_last_30_days} pengingat terkirim dalam 30 hari
                terakhir
                {reminder.last_sent_at
                  ? ` · terakhir ${formatDate(reminder.last_sent_at)}`
                  : ""}
              </p>
              {reminder.failed > 0 ? (
                <p className="mt-2 flex items-start gap-2 text-sm font-semibold text-red-600 dark:text-red-400">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {reminder.failed} pengingat gagal terkirim
                  {reminder.failed_retryable
                    ? ` · ${reminder.failed_retryable} menunggu dicoba lagi`
                    : ""}
                </p>
              ) : (
                <p className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  Tidak ada pengiriman gagal
                </p>
              )}
              {!reminder.cron ? (
                <p className="mt-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
                  Penjadwalan pengingat tidak ditemukan — perlu diperiksa.
                </p>
              ) : null}
              <details className="mt-3 text-sm text-slate-500">
                <summary className="cursor-pointer font-semibold text-teal-700 dark:text-emerald-300">
                  Rincian teknis
                </summary>
                <div className="mt-2 space-y-2">
                  {reminder.sent_by_stage_last_30_days ? (
                    <div className="flex flex-wrap gap-2">
                      {STAGE_LABELS.map(({ key, label }) => (
                        <Badge key={key} variant="muted">
                          {label}:{" "}
                          {reminder.sent_by_stage_last_30_days?.[key] ?? 0}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  <p>
                    Gagal {reminder.failed}
                    {reminder.failed_retryable !== undefined
                      ? ` (${reminder.failed_retryable} menunggu coba lagi, ${reminder.failed_exhausted ?? 0} habis percobaan)`
                      : ""}
                    {reminder.claimed_pending
                      ? ` · ${reminder.claimed_pending} sedang diproses`
                      : ""}
                  </p>
                  {reminder.cron ? (
                    <p>
                      Jadwal setiap hari 09.00 WIB
                      {cronNext ? `, ${cronNext}` : ""}
                      {reminder.cron.last_run_at
                        ? ` · jalan terakhir ${formatDateTime(reminder.cron.last_run_at)} (${reminder.cron.last_status ?? "-"})`
                        : " · belum pernah jalan"}
                    </p>
                  ) : null}
                </div>
              </details>
              <h4 className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                Siswa yang akan berakhir
              </h4>
              {!reminder.due_next_7_days_list ||
              reminder.due_next_7_days_list.length === 0 ? (
                <p className="mt-1 text-sm text-slate-500">
                  Tidak ada siswa Premium yang jatuh tempo dalam 7 hari.
                </p>
              ) : (
                <>
                  <ul className="mt-1 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                    {reminder.due_next_7_days_list.slice(0, 5).map(renderDueStudent)}
                  </ul>
                  {reminder.due_next_7_days_list.length > 5 ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-sm font-semibold text-teal-700 dark:text-emerald-300">
                        Lihat {reminder.due_next_7_days_list.length - 5} dari{" "}
                        {reminder.due_next_7_days} siswa
                      </summary>
                      <ul className="mt-1 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                        {reminder.due_next_7_days_list
                          .slice(5)
                          .map((student, index) => renderDueStudent(student, index + 5))}
                      </ul>
                    </details>
                  ) : null}
                  {reminder.due_next_7_days >
                  reminder.due_next_7_days_list.length ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Daftar menampilkan {reminder.due_next_7_days_list.length}{" "}
                      siswa terdekat dari {reminder.due_next_7_days} siswa yang
                      akan berakhir.
                    </p>
                  ) : null}
                </>
              )}
            </>
          )}
        </section>

        {/* PENGGINAT BELAJAR */}
        <section aria-label="Status pengingat belajar">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-teal-700 dark:text-emerald-300" />
            <h3 className="text-sm font-bold">Pengingat Belajar</h3>
            {learning?.cron ? (
              <Badge variant={learning.cron.active ? "success" : "danger"}>
                {learning.cron.active ? "Aktif" : "Tidak aktif"}
              </Badge>
            ) : null}
          </div>

          {learningError ? (
            <p className="mt-3 flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {learningError}
            </p>
          ) : !learning ? (
            <p className="mt-3 text-sm text-slate-500">
              Memuat status pengingat belajar…
            </p>
          ) : (
            <>
              <p className="mt-3 text-4xl font-extrabold leading-none">
                {learning.sent_this_week}
                <span className="ml-2 text-sm font-semibold text-slate-500">
                  pengingat terkirim minggu ini
                </span>
              </p>
              <p className="mt-2 text-sm text-slate-500">
                {learning.students_enabled_with_target} siswa menerima
                pengingat belajar
                {learning.last_sent_at
                  ? ` · terakhir ${formatDate(learning.last_sent_at)}`
                  : ""}
              </p>
              {learning.failed_this_week > 0 ? (
                <p className="mt-2 flex items-start gap-2 text-sm font-semibold text-red-600 dark:text-red-400">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {learning.failed_this_week} pengingat gagal terkirim minggu
                  ini
                </p>
              ) : (
                <p className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  Tidak ada pengiriman gagal minggu ini
                </p>
              )}
              {!learning.cron ? (
                <p className="mt-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
                  Penjadwalan pengingat tidak ditemukan — perlu diperiksa.
                </p>
              ) : null}
              <details className="mt-3 text-sm text-slate-500">
                <summary className="cursor-pointer font-semibold text-teal-700 dark:text-emerald-300">
                  Rincian teknis
                </summary>
                <div className="mt-2 space-y-2">
                  <p>
                    Hari ini {learning.claimed_today} dari batas{" "}
                    {learning.daily_cap} email/hari · 30 hari terakhir{" "}
                    {learning.sent_last_30_days} terkirim.
                  </p>
                  <p>
                    Maksimal 1 email per siswa per minggu, hanya Jumat–Minggu
                    09.00 WIB.
                    {learning.cron?.last_run_at
                      ? ` Jalan terakhir ${formatDateTime(learning.cron.last_run_at)} (${learning.cron.last_status ?? "-"}).`
                      : ""}
                  </p>
                </div>
              </details>
            </>
          )}
        </section>
        </div>
      </CardContent>
    </Card>
  );
}
