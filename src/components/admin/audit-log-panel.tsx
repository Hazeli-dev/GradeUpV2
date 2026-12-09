import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, ScrollText } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Tab Audit di Pengaturan admin: daftar perubahan penting
// (role/Premium, paket Premium, pengaturan, cabut tautan)
// dari RPC get_admin_audit_log(). Retensi 180 hari.

interface AuditEntry {
  id: string;
  actor_email: string | null;
  action: string;
  target: string | null;
  detail: Record<string, unknown> | null;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  ubah_pengguna: "Ubah role/Premium pengguna",
  tambah_paket_premium: "Tambah paket Premium",
  ubah_paket_premium: "Ubah paket Premium",
  hapus_paket_premium: "Hapus paket Premium",
  tambah_pengaturan: "Tambah pengaturan",
  ubah_pengaturan: "Ubah pengaturan",
  hapus_pengaturan: "Hapus pengaturan",
  cabut_tautan_laporan_orang_tua: "Cabut tautan laporan orang tua",
};

const PAGE_SIZE = 50;

function formatDateTime(value: string): string {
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

function summarizeDetail(detail: Record<string, unknown> | null): string {
  if (!detail) return "";
  const parts: string[] = [];
  const push = (label: string, from: unknown, to: unknown) => {
    if (from !== undefined && to !== undefined && from !== to) {
      parts.push(`${label}: ${String(from ?? "-")} → ${String(to ?? "-")}`);
    }
  };
  push("role", detail.role_lama, detail.role_baru);
  push("premium", detail.premium_lama, detail.premium_baru);
  push("harga", detail.harga_lama, detail.harga_baru);
  if (Array.isArray(detail.field) && detail.field.length > 0) {
    parts.push(`field: ${detail.field.join(", ")}`);
  }
  return parts.join(" · ");
}

export function AuditLogPanel() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc(
      "get_admin_audit_log",
      { p_limit: PAGE_SIZE, p_offset: (targetPage - 1) * PAGE_SIZE },
    );
    if (rpcError) {
      setEntries([]);
      setError(
        /get_admin_audit_log|function/i.test(rpcError.message)
          ? "Audit log belum tersedia di database. Fungsi get_admin_audit_log belum diterapkan."
          : `Gagal memuat audit log: ${rpcError.message}`,
      );
    } else {
      const result = data as { total: number; entries: AuditEntry[] };
      setTotal(result.total ?? 0);
      setEntries(result.entries ?? []);
      setPage(targetPage);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load(1);
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-white/85 shadow-[0_12px_36px_-24px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/80">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-bold">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
            <ScrollText className="h-4 w-4" />
          </span>
          Audit Log Admin
        </CardTitle>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load(page)}
          disabled={loading}
          className="gap-2 rounded-xl"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Muat Ulang
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Perubahan role/Premium pengguna, paket Premium, pengaturan sistem,
          dan pencabutan tautan laporan orang tua tercatat otomatis.
          Catatan disimpan 180 hari.
        </p>

        {loading && entries.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Memuat audit log…
          </p>
        ) : error ? (
          <p className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            {error}
          </p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada catatan audit. Perubahan penting berikutnya akan muncul
            di sini.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs uppercase tracking-wide text-muted-foreground dark:border-slate-700/70">
                    <th className="py-2 pr-3 font-semibold">Waktu</th>
                    <th className="py-2 pr-3 font-semibold">Pelaku</th>
                    <th className="py-2 pr-3 font-semibold">Aksi</th>
                    <th className="py-2 pr-3 font-semibold">Target</th>
                    <th className="py-2 font-semibold">Rincian</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800"
                    >
                      <td className="whitespace-nowrap py-2.5 pr-3 text-muted-foreground">
                        {formatDateTime(entry.created_at)}
                      </td>
                      <td className="py-2.5 pr-3 font-medium">
                        {entry.actor_email || "sistem"}
                      </td>
                      <td className="py-2.5 pr-3">
                        {ACTION_LABELS[entry.action] || entry.action}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {entry.target || "-"}
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {summarizeDetail(entry.detail) || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Menampilkan {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, total)} dari {total} catatan
              </span>
              <span className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => void load(page - 1)}
                >
                  Sebelumnya
                </Button>
                <span>
                  Halaman {page} dari {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => void load(page + 1)}
                >
                  Berikutnya
                </Button>
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
