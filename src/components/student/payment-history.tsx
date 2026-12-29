import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  ExternalLink,
  GraduationCap,
  Mail,
  Printer,
  ReceiptText,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { pesanErrorSiswa } from "@/lib/pesan-error";

interface PaymentItem {
  invoice_number: string;
  plan_name: string;
  amount: number | string | null;
  gross_amount: number | string | null;
  discount_amount: number | string | null;
  status: string | null;
  payment_method: string | null;
  payment_provider: string | null;
  paid_at: string | null;
  created_at: string | null;
  receipt_sent_at: string | null;
  refund_amount?: number | string | null;
  refund_reason?: string | null;
  refunded_at?: string | null;
  payment_url: string | null;
}

interface PaymentHistoryData {
  total: number;
  items: PaymentItem[];
  student_name: string;
  student_email: string | null;
  premium_until: string | null;
}

const PAGE_SIZE = 10;

function formatRupiah(value: number | string | null): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return "-";
  return `Rp${amount.toLocaleString("id-ID")}`;
}

function formatDate(value: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function statusLabel(status: string | null): {
  label: string;
  className: string;
  icon: typeof CheckCircle2;
} {
  switch (status) {
    case "settlement":
    case "success":
    case "capture":
      return {
        label: "Lunas",
        className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
        icon: CheckCircle2,
      };
    case "refund":
    case "refunded":
      return {
        label: "Refund",
        className: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
        icon: RotateCcw,
      };
    case "partial_refund":
      return {
        label: "Refund Sebagian",
        className: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
        icon: RotateCcw,
      };
    case "pending":
      return {
        label: "Menunggu",
        className: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
        icon: Clock3,
      };
    case "expire":
    case "expired":
      return {
        label: "Kedaluwarsa",
        className: "bg-slate-200 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
        icon: Clock3,
      };
    default:
      return {
        label: "Gagal",
        className: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
        icon: XCircle,
      };
  }
}

function isPaid(item: PaymentItem): boolean {
  return ["settlement", "success", "capture"].includes(item.status ?? "");
}

/**
 * Invoice pembayaran lunas. Dicetak/disimpan PDF dari browser;
 * CSS print di bawah hanya mencetak area invoice ini.
 */
function InvoiceSheet({
  item,
  studentName,
  premiumUntil,
}: {
  item: PaymentItem;
  studentName: string;
  premiumUntil: string | null;
}) {
  const rows: Array<[string, string]> = [
    ["Nomor invoice", item.invoice_number],
    ["Nama siswa", studentName],
    ["Paket", item.plan_name],
    ["Metode pembayaran", item.payment_method ?? "-"],
    ["Tanggal bayar", formatDate(item.paid_at)],
    ["Premium aktif sampai", formatDate(premiumUntil)],
  ];
  const discount = Number(item.discount_amount ?? 0);
  // Harga sebelum diskon diturunkan dari total dibayar + diskon.
  // Kolom gross_amount tidak konsisten antar-era: transaksi lama
  // menyimpannya sebagai harga sesudah diskon, transaksi baru
  // sebagai harga sebelum diskon. Turunan ini selalu konsisten:
  // harga paket − diskon = total dibayar.
  const originalPrice = Number(item.amount ?? 0) + discount;

  return (
    <div className="invoice-print-area relative overflow-hidden rounded-3xl bg-white text-slate-900 shadow-xl ring-1 ring-emerald-900/10">
      <div className="relative px-6 py-8 sm:px-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-700 text-white">
                <GraduationCap className="h-6 w-6" />
              </span>
              <span className="text-2xl font-extrabold tracking-tight text-emerald-900">
                Grade<span className="text-emerald-600">Up</span>
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Tanjunganom, Nganjuk
              <br />
              admin@gradeup.web.id · +62 812-3377-3620
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold uppercase tracking-[0.25em] text-emerald-700">
              Invoice
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" /> Lunas
            </p>
          </div>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-emerald-100">
          <table className="w-full text-sm">
            <tbody>
              {rows.map(([label, value]) => (
                <tr key={label} className="border-b border-emerald-50 last:border-0">
                  <td className="bg-emerald-50/60 px-4 py-2.5 text-slate-500">
                    {label}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">
                    {value}
                  </td>
                </tr>
              ))}
              {discount > 0 && (
                <>
                  <tr className="border-b border-emerald-50">
                    <td className="bg-emerald-50/60 px-4 py-2.5 text-slate-500">
                      Harga paket
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {formatRupiah(originalPrice)}
                    </td>
                  </tr>
                  <tr className="border-b border-emerald-50">
                    <td className="bg-emerald-50/60 px-4 py-2.5 text-slate-500">
                      Diskon promo
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-emerald-700">
                      −{formatRupiah(discount)}
                    </td>
                  </tr>
                </>
              )}
              <tr>
                <td className="bg-emerald-700 px-4 py-3 font-bold text-white">
                  Total dibayar
                </td>
                <td className="bg-emerald-700 px-4 py-3 text-base font-extrabold text-white">
                  {formatRupiah(item.amount)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-6 text-center text-xs leading-5 text-slate-500">
          Terima kasih sudah belajar bersama GradeUp. Simpan invoice ini
          sebagai bukti pembayaran kamu.
        </p>
      </div>
    </div>
  );
}

/**
 * Tab "Pembayaran" di Pengaturan: riwayat transaksi milik sendiri,
 * invoice untuk yang lunas, lanjut bayar untuk pending yang masih
 * berlaku, dan kirim ulang bukti bayar ke email.
 */
export function PaymentHistory() {
  const [data, setData] = useState<PaymentHistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [page, setPage] = useState(0);
  const [openInvoice, setOpenInvoice] = useState<string | null>(null);
  const [resending, setResending] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const { data: result, error } = await supabase.rpc(
          "get_my_payment_history",
          {
            p_limit: PAGE_SIZE,
            p_offset: page * PAGE_SIZE,
          },
        );
        if (cancelled) return;
        if (error || !result) {
          console.error("Gagal mengambil riwayat pembayaran:", error);
          setUnavailable(true);
          return;
        }
        setData(result as PaymentHistoryData);
        setUnavailable(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page]);

  async function handleResend(item: PaymentItem) {
    if (resending) return;
    setResending(item.invoice_number);
    try {
      const { data: result, error } = await supabase.functions.invoke(
        "send-payment-receipt",
        { body: { invoice_number: item.invoice_number, resend: true } },
      );
      if (error) {
        // Pesan jujur dari server bila tersedia.
        let message = "Bukti bayar belum berhasil dikirim. Coba lagi nanti.";
        try {
          const context = (error as { context?: Response }).context;
          const payload = context ? await context.json() : null;
          if (payload?.error) message = String(payload.error);
        } catch {
          // abaikan, pakai pesan umum
        }
        toast.error(pesanErrorSiswa(message, "Bukti bayar belum berhasil dikirim. Coba lagi nanti."));
        return;
      }
      if (result?.success) {
        toast.success(pesanErrorSiswa(result.message, "Bukti bayar terkirim ke email kamu."));
      } else {
        toast.error(pesanErrorSiswa(result?.error, "Bukti bayar belum berhasil dikirim."));
      }
    } catch (err) {
      console.error("Kirim ulang bukti bayar gagal:", err);
      toast.error("Bukti bayar belum berhasil dikirim. Coba lagi nanti.");
    } finally {
      setResending(null);
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const openItem =
    data?.items.find((item) => item.invoice_number === openInvoice) ?? null;

  return (
    <div className="space-y-5">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .invoice-print-area, .invoice-print-area * { visibility: visible; }
          .invoice-print-area {
            position: absolute; inset: 0; margin: 0;
            box-shadow: none; border-radius: 0;
          }
          @page { size: A4 portrait; margin: 12mm; }
        }
      `}</style>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
            Riwayat Pembayaran
          </CardTitle>
          <CardDescription>
            Semua transaksi Premium kamu. Invoice pembayaran lunas bisa
            dicetak atau disimpan sebagai PDF, dan bukti bayarnya bisa
            dikirim ulang ke email.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading && (
            <p className="py-6 text-center text-sm text-slate-500">
              Memuat riwayat pembayaran…
            </p>
          )}

          {!loading && unavailable && (
            <p className="py-6 text-center text-sm text-slate-500">
              Riwayat pembayaran belum tersedia. Coba muat ulang halaman ini
              sebentar lagi.
            </p>
          )}

          {!loading && !unavailable && data && data.items.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-500">
              Belum ada transaksi pembayaran. Transaksi Premium kamu akan
              tampil di sini.
            </p>
          )}

          {!loading &&
            data?.items.map((item) => {
              const status = statusLabel(item.status);
              const StatusIcon = status.icon;
              const paid = isPaid(item);
              return (
                <div
                  key={item.invoice_number}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/70 p-4 dark:border-white/10 dark:bg-white/5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {item.plan_name}
                      </p>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold",
                          status.className,
                        )}
                      >
                        <StatusIcon className="h-3.5 w-3.5" />
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-1 break-all text-xs text-slate-500 dark:text-slate-400">
                      {item.invoice_number} ·{" "}
                      {formatDate(paid ? item.paid_at : item.created_at)}
                      {item.payment_method ? ` · ${item.payment_method}` : ""}
                    </p>
                    {item.refunded_at && (
                      <p className="mt-0.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                        Refund {formatRupiah(item.refund_amount ?? null)} tercatat{" "}
                        {formatDate(item.refunded_at)}
                        {item.refund_reason ? ` · ${item.refund_reason}` : ""}
                      </p>
                    )}
                    {paid && item.receipt_sent_at && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Bukti bayar terkirim ke email{" "}
                        {formatDate(item.receipt_sent_at)}.
                      </p>
                    )}
                  </div>

                  <p className="text-base font-extrabold text-slate-900 dark:text-white">
                    {formatRupiah(item.amount)}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {paid && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setOpenInvoice(
                              openInvoice === item.invoice_number
                                ? null
                                : item.invoice_number,
                            )
                          }
                        >
                          <ReceiptText className="mr-1.5 h-4 w-4" />
                          {openInvoice === item.invoice_number
                            ? "Tutup Invoice"
                            : "Invoice"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={resending !== null}
                          onClick={() => void handleResend(item)}
                        >
                          <Mail className="mr-1.5 h-4 w-4" />
                          {resending === item.invoice_number
                            ? "Mengirim…"
                            : "Kirim Ulang Bukti"}
                        </Button>
                      </>
                    )}
                    {item.status === "pending" && item.payment_url && (
                      <Button type="button" size="sm" asChild>
                        <a
                          href={item.payment_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Lanjut Bayar
                          <ExternalLink className="ml-1.5 h-4 w-4" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}

          {!loading && data && data.total > PAGE_SIZE && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page === 0}
                onClick={() => setPage((prev) => Math.max(0, prev - 1))}
              >
                Sebelumnya
              </Button>
              <span className="text-sm text-slate-500">
                Halaman {page + 1} dari {totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((prev) => prev + 1)}
              >
                Berikutnya
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {openItem && data && (
        <div className="space-y-4">
          <InvoiceSheet
            item={openItem}
            studentName={data.student_name}
            premiumUntil={data.premium_until}
          />
          <div className="flex justify-center">
            <Button type="button" onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" />
              Cetak / Unduh PDF
            </Button>
          </div>
          <p className="text-center text-xs text-slate-500">
            Pada jendela cetak, pilih &quot;Simpan sebagai PDF&quot; untuk
            mengunduh invoice ini.
          </p>
        </div>
      )}
    </div>
  );
}
