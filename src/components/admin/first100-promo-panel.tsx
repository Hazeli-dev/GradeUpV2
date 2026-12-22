import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gift,
  Loader2,
  RefreshCw,
  Save,
  XCircle,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

// Panel Promo 100 Pendaftar Pertama di halaman Promo admin.
// Angka dari RPC get_first100_promo_status() (admin-only);
// perubahan lewat set_first100_promo_config().
// Bila SQL belum diterapkan, panel menampilkan keterangan
// "belum tersedia", bukan angka karangan.

const PAGE_SIZE = 20;

interface PromoRecipient {
  user_id: string;
  display_name: string;
  email: string | null;
  claimed_at: string;
  premium_until: string;
}

interface First100Status {
  enabled: boolean;
  quota: number;
  days: number;
  started_at: string | null;
  claimed: number;
  remaining: number;
  recipients: PromoRecipient[];
  total_recipients: number;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function First100PromoPanel() {
  const [status, setStatus] = useState<First100Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [page, setPage] = useState(0);

  // Form konfigurasi (disinkronkan dari status server).
  const [enabled, setEnabled] = useState(false);
  const [quota, setQuota] = useState("100");
  const [days, setDays] = useState("30");

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setError(null);

      const { data, error: rpcError } = await supabase.rpc(
        "get_first100_promo_status",
        { p_limit: PAGE_SIZE, p_offset: targetPage * PAGE_SIZE },
      );

      if (rpcError) {
        setStatus(null);
        setError(
          /get_first100_promo_status|function/i.test(rpcError.message)
            ? "Promo 100 pendaftar pertama belum tersedia di database. Fungsi get_first100_promo_status belum diterapkan."
            : `Gagal memuat promo 100 pendaftar pertama: ${rpcError.message}`,
        );
      } else {
        const loaded = data as First100Status;
        setStatus(loaded);
        setEnabled(loaded.enabled === true);
        setQuota(String(loaded.quota));
        setDays(String(loaded.days));
      }

      setLoading(false);
    },
    [],
  );

  useEffect(() => {
    void load(page);
  }, [load, page]);

  const handleSave = async () => {
    const quotaNumber = Number(quota);
    const daysNumber = Number(days);

    if (
      !Number.isInteger(quotaNumber) ||
      quotaNumber < 1 ||
      quotaNumber > 10000
    ) {
      setMessage({
        type: "error",
        text: "Kuota harus bilangan bulat antara 1 dan 10000.",
      });
      return;
    }

    if (
      !Number.isInteger(daysNumber) ||
      daysNumber < 1 ||
      daysNumber > 365
    ) {
      setMessage({
        type: "error",
        text: "Durasi harus bilangan bulat antara 1 dan 365 hari.",
      });
      return;
    }

    setSaving(true);
    setMessage(null);

    const { data, error: rpcError } = await supabase.rpc(
      "set_first100_promo_config",
      {
        p_enabled: enabled,
        p_quota: quotaNumber,
        p_days: daysNumber,
      },
    );

    if (rpcError) {
      setMessage({
        type: "error",
        text:
          /set_first100_promo_config|function/i.test(rpcError.message)
            ? "Fungsi set_first100_promo_config belum diterapkan di database."
            : `Gagal menyimpan pengaturan promo: ${rpcError.message}`,
      });
    } else {
      const saved = data as First100Status;
      setStatus(saved);
      setEnabled(saved.enabled === true);
      setQuota(String(saved.quota));
      setDays(String(saved.days));
      setPage(0);
      setMessage({
        type: "success",
        text: enabled
          ? `Promo aktif: ${quotaNumber} pendaftar pertama mendapat Premium gratis ${daysNumber} hari.`
          : "Promo dimatikan. Pendaftar baru tidak lagi menerima Premium gratis dari promo ini.",
      });
    }

    setSaving(false);
  };

  const totalPages = status
    ? Math.max(1, Math.ceil(status.total_recipients / PAGE_SIZE))
    : 1;

  return (
    <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80">
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Gift className="h-4 w-4" />
            </span>
            Promo 100 Pendaftar Pertama
            {status && (
              <Badge
                className={
                  status.enabled
                    ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300"
                }
              >
                {status.remaining <= 0
                  ? "Selesai — Kuota Habis"
                  : status.enabled
                    ? "Aktif"
                    : "Nonaktif"}
              </Badge>
            )}
          </CardTitle>
          <CardDescription className="mt-1">
            Pendaftar siswa baru otomatis mendapat Premium gratis
            selama kuota masih ada. Siswa lama tidak menghabiskan
            kuota.
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load(page)}
          disabled={loading}
          className="gap-2 rounded-xl"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {error ? (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : loading && !status ? (
          <div className="flex items-center gap-2 py-6 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat promo 100 pendaftar pertama…
          </div>
        ) : status ? (
          <>
            {message && (
              <div
                className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                  message.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
                }`}
              >
                {message.type === "success" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span className="flex-1">{message.text}</span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-700/70">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Sudah terpakai
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-950 dark:text-white">
                  {status.claimed}
                  <span className="text-base font-semibold text-slate-400">
                    {" "}
                    dari {status.quota}
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-700/70">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Sisa kuota
                </p>
                <p className="mt-1 text-2xl font-extrabold text-slate-950 dark:text-white">
                  {status.remaining}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-700/70">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Promo dimulai
                </p>
                <p className="mt-1 text-base font-bold text-slate-950 dark:text-white">
                  {formatDateTime(status.started_at)}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 p-4 dark:border-slate-700/70 lg:flex-row lg:items-end">
              <div className="flex items-center gap-3 lg:pb-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label="Aktifkan promo 100 pendaftar pertama"
                  onClick={() => setEnabled((value) => !value)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    enabled
                      ? "bg-emerald-600"
                      : "bg-slate-300 dark:bg-slate-600"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      enabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
                <div>
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">
                    {enabled ? "Promo aktif" : "Promo nonaktif"}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Berlaku untuk pendaftar berikutnya setelah disimpan.
                  </p>
                </div>
              </div>

              <div className="grid flex-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="first100-quota">
                    Kuota pendaftar (1–10000)
                  </Label>
                  <Input
                    id="first100-quota"
                    type="number"
                    min={1}
                    max={10000}
                    value={quota}
                    onChange={(event) => setQuota(event.target.value)}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="first100-days">
                    Durasi Premium gratis (hari, 1–365)
                  </Label>
                  <Input
                    id="first100-days"
                    type="number"
                    min={1}
                    max={365}
                    value={days}
                    onChange={(event) => setDays(event.target.value)}
                    className="rounded-xl"
                  />
                </div>
              </div>

              <Button
                onClick={() => void handleSave()}
                disabled={saving}
                className="gap-2 rounded-xl"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Simpan
              </Button>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-bold text-slate-950 dark:text-white">
                Penerima terbaru
              </h3>
              {status.recipients.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  Belum ada penerima. Pendaftar siswa baru berikutnya
                  akan menerima Premium gratis secara otomatis selama
                  promo aktif dan kuota masih ada.
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
                    <table className="w-full min-w-[560px] text-left text-sm">
                      <thead className="bg-emerald-50/80 text-xs uppercase text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-3 font-semibold">
                            Siswa
                          </th>
                          <th className="px-4 py-3 font-semibold">
                            Tanggal klaim
                          </th>
                          <th className="px-4 py-3 font-semibold">
                            Premium sampai
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {status.recipients.map((recipient) => (
                          <tr
                            key={recipient.user_id}
                            className="transition-colors hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30"
                          >
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-950 dark:text-white">
                                {recipient.display_name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {recipient.email ?? "-"}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {formatDateTime(recipient.claimed_at)}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {formatDate(recipient.premium_until)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="mt-3 flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
                      <span>
                        Halaman {page + 1} dari {totalPages} ·{" "}
                        {status.total_recipients} penerima
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={page === 0 || loading}
                          onClick={() =>
                            setPage((value) => Math.max(0, value - 1))
                          }
                          className="gap-1 rounded-xl"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Sebelumnya
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={page + 1 >= totalPages || loading}
                          onClick={() =>
                            setPage((value) =>
                              Math.min(totalPages - 1, value + 1),
                            )
                          }
                          className="gap-1 rounded-xl"
                        >
                          Berikutnya
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
