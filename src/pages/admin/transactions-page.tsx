import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Download,
  Loader2,
  ExternalLink,
  Eye,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Wallet,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { FilterSelect } from "@/components/shared/filter-select";
import {
  EmptyState,
  ErrorState,
  TableSkeleton,
} from "@/components/shared/states";
import { PaymentBadge } from "@/components/admin/badges";
import { useAsync } from "@/hooks/use-async";
import { listTransactionsPage } from "@/services/admin.service";
import { formatDate, formatRupiah } from "@/utils/format";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { csvDateStamp, downloadCsv } from "@/lib/csv-export";
import { toast } from "sonner";
import type { Transaction } from "@/types";

const STATUS_OPTIONS = [
  "Refund",
  "success",
  "pending",
  "failed",
  "expired",
  "Berhasil",
  "Menunggu",
  "Gagal",
];

// =====================================================
// DESIGN TOKENS (tampilan saja, tidak terkait logika)
// =====================================================

// Permukaan kaca lembut untuk card dan panel.
const GLASS =
  "border border-emerald-900/10 bg-white/75 backdrop-blur-md shadow-[0_10px_35px_-15px_rgba(6,78,59,0.25)] dark:border-emerald-400/10 dark:bg-slate-900/60 dark:shadow-[0_10px_35px_-15px_rgba(0,0,0,0.55)]";

// Permukaan kecil di dalam card dan dialog.
const INSET =
  "border border-emerald-900/10 bg-white/70 dark:border-emerald-400/10 dark:bg-slate-950/40";

// Animasi ringan. Dimatikan otomatis jika prefers-reduced-motion aktif.
const PAGE_STYLES = `
@keyframes gu-float {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(0, -14px, 0); }
}
@keyframes gu-drift {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(16px, 12px, 0) scale(1.05); }
}
.gu-float { animation: gu-float 10s ease-in-out infinite; }
.gu-drift { animation: gu-drift 18s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .gu-float, .gu-drift { animation: none !important; }
}
`;

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
  tone: "emerald" | "amber" | "rose" | "blue";
}) {
  const tones = {
    emerald: {
      icon: "bg-emerald-50 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400",
      accent: "from-emerald-400 to-teal-500",
      glow: "bg-emerald-500/15",
      hover: "hover:border-emerald-500/40",
    },
    amber: {
      icon: "bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400",
      accent: "from-amber-400 to-orange-400",
      glow: "bg-amber-500/15",
      hover: "hover:border-amber-500/40",
    },
    rose: {
      icon: "bg-rose-50 text-rose-700 ring-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400",
      accent: "from-rose-400 to-pink-500",
      glow: "bg-rose-500/15",
      hover: "hover:border-rose-500/40",
    },
    blue: {
      icon: "bg-blue-50 text-blue-700 ring-blue-500/20 dark:bg-blue-500/10 dark:text-blue-400",
      accent: "from-sky-400 to-blue-500",
      glow: "bg-blue-500/15",
      hover: "hover:border-blue-500/40",
    },
  };

  return (
    <Card
      className={cn(
        "group relative overflow-hidden p-5 transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none",
        GLASS,
        tones[tone].hover
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full blur-2xl",
          tones[tone].glow
        )}
      />

      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground">
            {title}
          </p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-foreground">
            {value}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {description}
          </p>
        </div>

        <div className={`rounded-xl p-3 ring-1 ${tones[tone].icon}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>

      <div
        className={`absolute bottom-0 left-0 h-1 w-full bg-gradient-to-r ${tones[tone].accent}`}
      />
    </Card>
  );
}

const PAGE_SIZE = 50;

export default function AdminTransactionsPage() {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [status, setStatus] = useState("all");
  const [plan, setPlan] = useState("all");
  const [page, setPage] = useState(1);

  // Pencarian diterapkan di server; jeda 300ms agar tidak
  // menembak query pada setiap ketikan.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, status, plan]);

  const { data, loading, error, reload } = useAsync(
    () =>
      listTransactionsPage({
        page,
        pageSize: PAGE_SIZE,
        q: debouncedQ,
        status,
        plan,
      }),
    [page, debouncedQ, status, plan],
  );
  const [detail, setDetail] = useState<Transaction | null>(null);
  const [exporting, setExporting] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<Transaction | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refunding, setRefunding] = useState(false);

  function openRefund(transaction: Transaction) {
    setRefundTarget(transaction);
    setRefundAmount(String(transaction.amount ?? ""));
    setRefundReason("");
  }

  // Catat refund lewat RPC admin-only. Ini hanya pencatatan:
  // uang dikembalikan manual oleh pemilik lewat Duitku/bank.
  async function handleRefund() {
    if (!refundTarget || refunding) return;
    const amount = Number(refundAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Jumlah refund harus lebih dari nol.");
      return;
    }
    if (amount > refundTarget.amount) {
      toast.error("Jumlah refund melebihi jumlah yang dibayar.");
      return;
    }
    if (refundReason.trim().length < 3) {
      toast.error("Alasan refund wajib diisi.");
      return;
    }
    setRefunding(true);
    try {
      const { data, error } = await supabase.rpc("admin_record_refund", {
        p_payment_transaction_id: refundTarget.id,
        p_amount: amount,
        p_reason: refundReason.trim(),
      });
      if (error) throw error;
      toast.success(
        data?.full_refund
          ? "Refund penuh tercatat. Premium siswa disesuaikan; kembalikan uangnya manual lewat Duitku/bank."
          : "Refund sebagian tercatat. Premium siswa tidak diubah; kembalikan uangnya manual lewat Duitku/bank.",
      );
      setRefundTarget(null);
      reload();
    } catch (error: any) {
      toast.error(
        /function|schema cache|does not exist/i.test(error?.message || "")
          ? "Fungsi refund belum terpasang di server (SQL refund-admin belum diterapkan)."
          : `Gagal mencatat refund: ${error?.message || "Terjadi kesalahan"}`,
      );
    } finally {
      setRefunding(false);
    }
  }

  // Rekonsiliasi: tanya status transaksi pending langsung ke
  // Duitku lewat Edge Function admin-check-payment. Bila
  // Duitku menyatakan lunas, Premium diaktifkan server lewat
  // jalur resmi; hasil pemeriksaan ditampilkan apa adanya.
  async function handleCheckDuitku(transaction: Transaction) {
    const orderId = transaction.merchant_order_id || transaction.invoice;
    if (!orderId || checkingId) return;
    setCheckingId(transaction.id);
    try {
      const { data, error } = await supabase.functions.invoke(
        "admin-check-payment",
        { body: { merchant_order_id: orderId } },
      );
      if (error) {
        let message = error.message;
        try {
          const context = (error as { context?: Response }).context;
          const payload = context ? await context.clone().json() : null;
          if (payload?.error) message = payload.error;
        } catch {
          // pesan bawaan tetap dipakai
        }
        toast.error(
          /not found|404/i.test(message)
            ? "Fungsi pemeriksaan Duitku belum terpasang di server. Hubungi pengembang untuk deploy admin-check-payment."
            : `Pemeriksaan gagal: ${message}`,
        );
        return;
      }
      if (data?.success) {
        toast.success(data.message || "Pemeriksaan selesai.");
        reload();
      } else {
        toast.error(data?.error || "Pemeriksaan gagal.");
      }
    } catch {
      toast.error("Tidak dapat menghubungi server pemeriksaan pembayaran.");
    } finally {
      setCheckingId(null);
    }
  }

  const transactions = data?.rows ?? [];
  const total = data?.total ?? 0;
  const plans = data?.plans ?? [];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = transactions;

  // Ekspor CSV transaksi: diambil bertahap 500/batch dari server,
  // hanya transaksi Production Duitku (sama seperti daftar), dan
  // mengikuti filter pencarian/status/paket yang sedang tampil.
  // Dibatasi 5.000 baris hasil ekspor dengan keterangan jujur.
  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const batchSize = 500;
      const maxRows = 5000;
      const maxScan = 20000;
      const keyword = q.trim().toLowerCase();
      const normalize = (value: unknown) => {
        const v = String(value ?? "").toLowerCase().trim();
        if (["success", "paid", "settlement", "completed", "berhasil"].includes(v)) return "Berhasil";
        if (["refund", "refunded", "partial_refund"].includes(v)) return "Refund";
        if (["failed", "failure", "deny", "denied", "cancel", "cancelled", "canceled", "expire", "expired", "gagal"].includes(v)) return "Gagal";
        return "Menunggu";
      };
      const rows: unknown[][] = [];
      let scanned = 0;
      let truncated = false;
      for (let from = 0; from < maxScan && rows.length < maxRows; from += batchSize) {
        const { data, error } = await supabase
          .from("payment_transactions")
          .select(
            "id, user_id, merchant_order_id, amount, status, payment_method, reference, created_at, premium_plans ( name )",
          )
          // Hanya Production Duitku, disaring server seperti daftar
          // transaksi; raw_response tidak perlu ikut diunduh.
          .eq("raw_response->>merchantCode", "D25895")
          .order("created_at", { ascending: false })
          .range(from, from + batchSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        scanned += data.length;

        const production = data as any[];
        const userIds = [
          ...new Set(production.map((tx) => tx.user_id).filter(Boolean)),
        ];
        const profilesById = new Map<string, any>();
        if (userIds.length > 0) {
          const { data: profiles, error: profileError } = await supabase
            .from("profiles")
            .select("id, email, full_name, name")
            .in("id", userIds);
          if (profileError) throw profileError;
          for (const profile of profiles ?? []) {
            profilesById.set(profile.id, profile);
          }
        }

        for (const tx of production) {
          const profile = tx.user_id ? profilesById.get(tx.user_id) : null;
          const email = profile?.email || "";
          const name = profile?.full_name || profile?.name || email || "Pengguna tidak diketahui";
          const orderId = tx.merchant_order_id || `INV-${String(tx.id).slice(0, 8).toUpperCase()}`;
          const planName = tx.premium_plans?.name || "Paket Premium";
          const statusLabel = normalize(tx.status);
          if (status !== "all" && statusLabel.toLowerCase() !== status.toLowerCase()) continue;
          if (plan !== "all" && planName !== plan) continue;
          if (
            keyword &&
            !(
              orderId.toLowerCase().includes(keyword) ||
              name.toLowerCase().includes(keyword) ||
              email.toLowerCase().includes(keyword)
            )
          ) {
            continue;
          }
          rows.push([
            orderId, name, email, planName, Number(tx.amount ?? 0),
            statusLabel, tx.payment_method || "", tx.reference || "",
            tx.created_at || "",
          ]);
          if (rows.length >= maxRows) {
            truncated = true;
            break;
          }
        }
        if (data.length < batchSize) break;
        if (from + batchSize >= maxScan) truncated = true;
      }
      downloadCsv(
        `gradeup-transaksi-${csvDateStamp()}.csv`,
        ["Order ID", "Nama", "Email", "Paket", "Jumlah (Rp)", "Status", "Metode", "Referensi", "Tanggal"],
        rows,
      );
      toast.success(
        truncated
          ? `CSV terunduh ${rows.length} transaksi sesuai filter (batas ekspor 5.000, dipindai ${scanned} baris). Persempit filter untuk sisanya.`
          : `CSV ${rows.length} transaksi sesuai filter berhasil diunduh.`,
      );
    } catch (error: any) {
      toast.error(`Gagal mengekspor CSV: ${error?.message || "Terjadi kesalahan"}`);
    } finally {
      setExporting(false);
    }
  };

  const stats = data?.stats ?? {
    revenue: 0,
    successful: 0,
    pending: 0,
    failed: 0,
    filteredRevenue: 0,
  };

  return (
    <div className="relative isolate min-h-full">
      <style>{PAGE_STYLES}</style>

      {/* BACKGROUND DEKORATIF (tidak interaktif) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-50/80 via-transparent to-teal-50/60 dark:from-emerald-950/30 dark:via-transparent dark:to-teal-950/20" />

        <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,rgba(5,150,105,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(5,150,105,0.07)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_80%_50%_at_50%_0%,black,transparent)] dark:opacity-40" />

        <div className="gu-drift absolute -left-28 top-72 h-[24rem] w-[24rem] rounded-full bg-emerald-400/20 blur-3xl dark:bg-emerald-500/12" />
        <div className="gu-float absolute -right-24 top-[34rem] h-[22rem] w-[22rem] rounded-full bg-teal-400/20 blur-3xl dark:bg-teal-500/12" />
        <div className="absolute -left-20 bottom-20 h-[20rem] w-[20rem] rounded-full bg-lime-300/15 blur-3xl dark:bg-emerald-600/10" />
      </div>

      <div className="relative space-y-7 pb-8">
        <PageHeader
          title="Manajemen Transaksi Duitku"
          description="Pantau pembayaran, pendapatan, dan aktivitas langganan GradeUp."
        />

        {/* STATISTICS */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Pendapatan"
            value={formatRupiah(stats.revenue)}
            description="Akumulasi transaksi berhasil"
            icon={Wallet}
            tone="emerald"
          />

          <StatCard
            title="Pembayaran Berhasil"
            value={stats.successful.toLocaleString("id-ID")}
            description="Transaksi terkonfirmasi"
            icon={CheckCircle2}
            tone="blue"
          />

          <StatCard
            title="Menunggu Pembayaran"
            value={stats.pending.toLocaleString("id-ID")}
            description="Transaksi belum terselesaikan"
            icon={Clock3}
            tone="amber"
          />

          <StatCard
            title="Transaksi Gagal"
            value={stats.failed.toLocaleString("id-ID")}
            description="Pembayaran gagal atau kedaluwarsa"
            icon={XCircle}
            tone="rose"
          />
        </section>

        {/* TABLE HEADER */}
        <Card className={cn("relative overflow-hidden", GLASS)}>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-emerald-400/10 blur-3xl"
          />

          <div className="relative flex flex-col gap-4 border-b border-emerald-900/10 bg-gradient-to-r from-emerald-500/[0.07] via-transparent to-transparent p-5 dark:border-emerald-400/10 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 ring-1 ring-emerald-500/15 dark:text-emerald-400">
                  <ReceiptText className="h-5 w-5" />
                </div>

                <div>
                  <h2 className="text-base font-bold">
                    Riwayat Transaksi Duitku
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Daftar seluruh pembayaran yang tercatat di sistem GradeUp
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 self-start lg:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExportCsv()}
              disabled={loading || exporting}
              className="gap-2 border-emerald-900/10 bg-white/60 hover:bg-emerald-500/10 dark:border-emerald-400/10 dark:bg-slate-950/40"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Ekspor CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => reload()}
              disabled={loading}
              className="gap-2 border-emerald-900/10 bg-white/60 hover:bg-emerald-500/10 dark:border-emerald-400/10 dark:bg-slate-950/40"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Perbarui Data
            </Button>
            </div>
          </div>

          {/* FILTERS */}
          <div className="relative flex flex-col gap-3 border-b border-emerald-900/10 bg-emerald-500/[0.04] p-5 dark:border-emerald-400/10 md:flex-row">
            <div className="relative min-w-0 flex-1">
              <SearchInput
                value={q}
                onChange={setQ}
                placeholder="Cari Order ID Duitku, nama, atau email..."
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:w-auto">
              <FilterSelect
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
                allLabel="Semua Status"
              />

              <FilterSelect
                value={plan}
                onChange={setPlan}
                options={plans}
                allLabel="Semua Paket"
              />
            </div>
          </div>

          {/* TABLE SUMMARY */}
          <div className="relative flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Menampilkan{" "}
              <span className="font-bold text-foreground">
                {total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
                {(page - 1) * PAGE_SIZE + filtered.length}
              </span>{" "}
              dari{" "}
              <span className="font-bold text-foreground">
                {total.toLocaleString("id-ID")}
              </span>{" "}
              transaksi sesuai filter
            </p>

            <p className="text-sm text-muted-foreground">
              Pendapatan sesuai filter:{" "}
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
{formatRupiah(stats.filteredRevenue)}
              </span>
            </p>
          </div>

          {/* TABLE CONTENT */}
          {loading ? (
            <div className="relative p-5">
              <TableSkeleton />
            </div>
          ) : error ? (
            <div className="relative p-5">
              <ErrorState message={error} onRetry={reload} />
            </div>
          ) : filtered.length === 0 ? (
            <div className="relative px-5 py-12">
              {total === 0 && !debouncedQ && status === "all" && plan === "all" ? (
                <EmptyState
                  title="Belum ada transaksi"
                  description="Transaksi pembayaran Duitku akan muncul di halaman ini."
                />
              ) : (
                <EmptyState
                  title="Transaksi tidak ditemukan"
                  description="Coba ubah kata kunci pencarian atau filter yang digunakan."
                />
              )}
            </div>
          ) : (
            <div className="relative w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-emerald-500/[0.06] hover:bg-emerald-500/[0.06]">
                    <TableHead className="whitespace-nowrap pl-5">
                      Order ID Duitku
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      Pengguna
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      Paket
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      Metode
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      Jumlah
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      Status
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      Tanggal
                    </TableHead>
                    <TableHead className="whitespace-nowrap pr-5 text-right">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {filtered.map((transaction) => {
                    const displayOrderId = transaction.merchant_order_id || transaction.invoice || "-";

                    return (
                      <TableRow
                        key={transaction.id}
                        className="transition-colors hover:bg-emerald-500/[0.05] motion-reduce:transition-none"
                      >
                        <TableCell className="whitespace-nowrap pl-5">
                          <div className="flex items-center gap-2">
                            <div className="rounded-lg bg-emerald-500/10 p-2 ring-1 ring-emerald-500/10">
                              <ReceiptText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            </div>

                            <span className="font-mono text-xs font-semibold">
                              {displayOrderId}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="min-w-[150px]">
                            <p className="font-semibold text-foreground">
                              {transaction.userName}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {transaction.userEmail || "Email tidak tersedia"}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <CreditCard className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-medium">
                              {transaction.plan}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-xs font-bold uppercase">
                          {transaction.method || "Duitku"}
                        </TableCell>

                        <TableCell className="whitespace-nowrap font-bold">
                          {formatRupiah(transaction.amount)}
                        </TableCell>

                        <TableCell>
                          <PaymentBadge status={transaction.status} />
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                          {formatDate(transaction.date)}
                        </TableCell>

                        <TableCell className="pr-5 text-right">
                          <div className="flex justify-end gap-2">
                            {["pending", "menunggu"].includes(
                              transaction.status.toLowerCase(),
                            ) && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-2 border-amber-600/30 bg-amber-50/70 text-amber-800 hover:bg-amber-100 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-300"
                                disabled={checkingId !== null}
                                onClick={() => handleCheckDuitku(transaction)}
                              >
                                {checkingId === transaction.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <RefreshCw className="h-4 w-4" />
                                )}
                                Periksa ke Duitku
                              </Button>
                            )}
                            {transaction.status === "Berhasil" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-2 border-rose-600/30 bg-rose-50/70 text-rose-800 hover:bg-rose-100 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-300"
                                onClick={() => openRefund(transaction)}
                              >
                                <RotateCcw className="h-4 w-4" />
                                Refund
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-2 border-emerald-900/10 bg-white/60 hover:bg-emerald-500/10 dark:border-emerald-400/10 dark:bg-slate-950/40"
                              onClick={() => setDetail(transaction)}
                            >
                              <Eye className="h-4 w-4" />
                              Detail
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {/* TABLE FOOTER */}
          {!loading && !error && filtered.length > 0 && (
            <div className="relative flex flex-col gap-2 border-t border-emerald-900/10 bg-emerald-500/[0.04] px-5 py-3 dark:border-emerald-400/10 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Data tersinkronisasi otomatis dengan Duitku Payment Gateway.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="gap-1 border-emerald-900/10 bg-white/60 hover:bg-emerald-500/10 dark:border-emerald-400/10 dark:bg-slate-950/40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Sebelumnya
                </Button>
                <p className="text-xs font-medium text-muted-foreground">
                  Halaman {page} dari {totalPages.toLocaleString("id-ID")}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages || loading}
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  className="gap-1 border-emerald-900/10 bg-white/60 hover:bg-emerald-500/10 dark:border-emerald-400/10 dark:bg-slate-950/40"
                >
                  Berikutnya
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* TRANSACTION DETAIL MODAL */}
      <Dialog
        open={!!detail}
        onOpenChange={(open) => !open && setDetail(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto border-emerald-900/10 bg-gradient-to-b from-white to-emerald-50/70 dark:border-emerald-400/10 dark:from-slate-900 dark:to-[#0a1f1b] sm:max-w-xl">
          {detail && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent"
              />

              <DialogHeader>
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-700/25">
                  <ReceiptText className="h-5 w-5" />
                </div>

                <DialogTitle className="text-xl font-bold">
                  Detail Transaksi Duitku
                </DialogTitle>

                <DialogDescription className="font-mono text-xs">
                  {detail.merchant_order_id || detail.invoice}
                </DialogDescription>
              </DialogHeader>

              <div className="mt-3 space-y-5">
                <div className="relative overflow-hidden rounded-xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-white/50 to-teal-500/10 p-4 dark:via-slate-900/40">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-emerald-400/20 blur-2xl"
                  />

                  <p className="relative text-xs font-medium text-muted-foreground">
                    Total Pembayaran
                  </p>

                  <p className="relative mt-2 text-2xl font-bold tracking-tight">
                    {formatRupiah(detail.amount)}
                  </p>

                  <div className="relative mt-3">
                    <PaymentBadge status={detail.status} />
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-sm font-bold">
                    Informasi Pengguna
                  </h3>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className={cn("rounded-xl p-3", INSET)}>
                      <p className="text-xs text-muted-foreground">
                        Nama Pengguna
                      </p>
                      <p className="mt-1 break-words text-sm font-semibold">
                        {detail.userName}
                      </p>
                    </div>

                    <div className={cn("rounded-xl p-3", INSET)}>
                      <p className="text-xs text-muted-foreground">
                        Email
                      </p>
                      <p className="mt-1 break-all text-sm font-semibold">
                        {detail.userEmail || "-"}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-sm font-bold">
                    Informasi Pembayaran
                  </h3>

                  <div
                    className={cn(
                      "divide-y divide-emerald-900/10 rounded-xl dark:divide-emerald-400/10",
                      INSET
                    )}
                  >
                    <div className="flex items-center justify-between gap-4 p-3">
                      <span className="text-sm text-muted-foreground">
                        Paket
                      </span>
                      <span className="text-right text-sm font-semibold">
                        {detail.plan}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-4 p-3">
                      <span className="text-sm text-muted-foreground">
                        Metode Pembayaran
                      </span>
                      <span className="text-right text-sm font-semibold uppercase">
                        {detail.method || "Duitku"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-4 p-3">
                      <span className="text-sm text-muted-foreground">
                        Tanggal Transaksi
                      </span>
                      <span className="text-right text-sm font-semibold">
                        {formatDate(detail.date)}
                      </span>
                    </div>

                    {detail.reference && (
                      <div className="flex items-center justify-between gap-4 p-3">
                        <span className="text-sm text-muted-foreground">
                          Referensi Duitku
                        </span>
                        <span className="max-w-[60%] break-all text-right font-mono text-xs font-semibold">
                          {detail.reference}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-4 p-3">
                      <span className="text-sm text-muted-foreground">
                        ID Sistem (UUID)
                      </span>
                      <span className="max-w-[60%] break-all text-right font-mono text-xs">
                        {detail.id}
                      </span>
                    </div>
                  </div>
                </div>

                {detail.refunded_at && (
                  <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.07] p-4 text-sm">
                    <p className="font-bold text-rose-800 dark:text-rose-300">
                      Refund tercatat {formatRupiah(detail.refund_amount ?? 0)}
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {formatDate(detail.refunded_at)}
                      {detail.refund_reason ? ` · ${detail.refund_reason}` : ""}
                    </p>
                  </div>
                )}

                {detail.payment_url && (
                  <Button
                    className="w-full gap-2 bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-700/20 hover:from-emerald-600 hover:to-teal-700 hover:text-white"
                    onClick={() =>
                      window.open(
                        detail.payment_url,
                        "_blank",
                        "noopener,noreferrer"
                      )
                    }
                  >
                    <ExternalLink className="h-4 w-4" /> Buka Checkout Duitku
                  </Button>
                )}

                <div className="flex justify-end pt-1">
                  <Button
                    variant="outline"
                    className="border-emerald-900/10 bg-white/60 hover:bg-emerald-500/10 dark:border-emerald-400/10 dark:bg-slate-950/40"
                    onClick={() => setDetail(null)}
                  >
                    Tutup
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* DIALOG CATAT REFUND */}
      <Dialog
        open={!!refundTarget}
        onOpenChange={(open) => !open && !refunding && setRefundTarget(null)}
      >
        <DialogContent className="border-emerald-900/10 bg-gradient-to-b from-white to-emerald-50/70 dark:border-emerald-400/10 dark:from-slate-900 dark:to-[#0a1f1b] sm:max-w-md">
          {refundTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl font-bold">
                  Catat Refund
                </DialogTitle>
                <DialogDescription>
                  {refundTarget.userName} · {refundTarget.plan} · dibayar{" "}
                  {formatRupiah(refundTarget.amount)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <label className="text-sm font-semibold" htmlFor="refund-amount">
                    Jumlah refund (Rp)
                  </label>
                  <input
                    id="refund-amount"
                    type="number"
                    min={1}
                    max={refundTarget.amount}
                    value={refundAmount}
                    onChange={(event) => setRefundAmount(event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-emerald-900/15 bg-white/80 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-emerald-400/15 dark:bg-slate-950/50"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Maksimal {formatRupiah(refundTarget.amount)}. Refund penuh
                    menyesuaikan Premium siswa; refund sebagian tidak mengubah
                    Premium.
                  </p>
                </div>

                <div>
                  <label className="text-sm font-semibold" htmlFor="refund-reason">
                    Alasan refund (wajib)
                  </label>
                  <textarea
                    id="refund-reason"
                    rows={3}
                    value={refundReason}
                    onChange={(event) => setRefundReason(event.target.value)}
                    placeholder="Mis. pembayaran dobel, Premium tidak aktif karena gangguan teknis"
                    className="mt-1.5 w-full rounded-xl border border-emerald-900/15 bg-white/80 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-emerald-400/15 dark:bg-slate-950/50"
                  />
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-3.5 text-sm leading-6">
                  <p className="font-bold">Perhatian</p>
                  <p className="text-muted-foreground">
                    Pencatatan ini <strong>tidak mengirim uang otomatis</strong>.
                    Uang tetap harus dikembalikan manual oleh pemilik lewat
                    Duitku/bank. Pada refund penuh, masa Premium dari paket ini
                    dicabut/disesuaikan — Premium dari pembelian lain atau promo
                    yang masih berlaku tidak ikut hilang.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    disabled={refunding}
                    onClick={() => setRefundTarget(null)}
                  >
                    Batal
                  </Button>
                  <Button
                    disabled={refunding}
                    onClick={() => void handleRefund()}
                    className="gap-2 bg-rose-600 text-white hover:bg-rose-700 hover:text-white"
                  >
                    {refunding ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    Catat Refund
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
