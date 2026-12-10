import { useEffect, useState } from "react";
import {
  Copy,
  Link2,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Users,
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
import { Input } from "@/components/ui/input";
import {
  createReportLink,
  fetchMyReportLink,
  reportUrl,
  revokeReportLinks,
  type MyReportLink,
} from "@/services/parent-report.service";
import { cn } from "@/lib/utils";

/**
 * Kartu "Laporan untuk Orang Tua" di Pengaturan > Akun.
 * Siswa membuat tautan rahasia; orang tua membuka tautan itu tanpa
 * login untuk melihat ringkasan belajar. Tautan berlaku 90 hari,
 * bisa diganti atau dimatikan kapan saja.
 */

function formatExpiry(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
export function ParentReportCard() {
  const [link, setLink] = useState<MyReportLink | null>(null);
  const token = link && !link.expired ? link.token : null;
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchMyReportLink()
      .then((myLink) => {
        if (cancelled) return;
        setLink(myLink);
      })
      .catch((err) => {
        console.error("Gagal mengambil tautan laporan:", err);
        if (!cancelled) setUnavailable(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreate() {
    setWorking(true);
    try {
      const newLink = await createReportLink();
      setLink(newLink);
      toast.success(
        link
          ? "Tautan baru dibuat. Tautan lama sudah tidak berlaku."
          : "Tautan laporan orang tua berhasil dibuat."
      );
    } catch (err) {
      console.error("Gagal membuat tautan laporan:", err);
      toast.error("Gagal membuat tautan. Coba lagi sebentar lagi.");
    } finally {
      setWorking(false);
    }
  }

  async function handleRevoke() {
    setWorking(true);
    try {
      await revokeReportLinks();
      setLink(null);
      toast.success("Tautan laporan dimatikan.");
    } catch (err) {
      console.error("Gagal mematikan tautan laporan:", err);
      toast.error("Gagal mematikan tautan. Coba lagi sebentar lagi.");
    } finally {
      setWorking(false);
    }
  }

  async function handleCopy() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(reportUrl(token));
      toast.success("Tautan disalin. Kirimkan ke orang tuamu ya!");
    } catch {
      toast.error("Gagal menyalin. Salin tautannya secara manual.");
    }
  }

  return (
    <Card className="card-premium relative overflow-hidden">
      <CardHeader className="relative">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <CardTitle>Laporan untuk Orang Tua</CardTitle>
            <CardDescription className="mt-1">
              Buat tautan khusus agar orang tuamu bisa melihat ringkasan
              belajarmu tanpa perlu login. Tautan berlaku 90 hari.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="relative space-y-4">
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm leading-relaxed text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Siapa pun yang memiliki tautan ini bisa melihat ringkasan
            belajarmu (streak, XP, materi dan ujian terakhir, badge).
            Email, nomor telepon, dan data pribadimu tidak ditampilkan.
            Bagikan hanya ke orang tuamu, dan ganti atau matikan tautan
            kapan saja bila perlu.
          </span>
        </p>

        {loading ? (
          <p className="text-sm text-muted-foreground">
            Memeriksa tautan laporan...
          </p>
        ) : unavailable ? (
          <p className="text-sm text-muted-foreground">
            Fitur laporan orang tua belum tersedia saat ini. Coba lagi
            nanti.
          </p>
        ) : link?.expired ? (
          <>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Tautan laporanmu sudah kedaluwarsa
              {formatExpiry(link.expiresAt)
                ? ` pada ${formatExpiry(link.expiresAt)}`
                : ""}
              . Buat tautan baru lalu kirimkan lagi ke orang tuamu;
              tautan baru berlaku 90 hari.
            </p>
            <Button type="button" onClick={handleCreate} disabled={working}>
              <Link2 className="mr-2 h-4 w-4" />
              {working ? "Membuat tautan..." : "Buat Tautan Baru"}
            </Button>
          </>
        ) : token ? (
          <>
            {formatExpiry(link?.expiresAt ?? null) && (
              <p className="text-sm text-muted-foreground">
                Tautan ini berlaku sampai{" "}
                <span className="font-semibold text-foreground">
                  {formatExpiry(link?.expiresAt ?? null)}
                </span>
                . Setelah itu buat tautan baru dan kirimkan lagi ke
                orang tuamu.
              </p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                readOnly
                value={reportUrl(token)}
                aria-label="Tautan laporan orang tua"
                className="font-mono text-xs sm:text-sm"
                onFocus={(event) => event.target.select()}
              />
              <Button
                type="button"
                onClick={handleCopy}
                disabled={working}
                className="shrink-0"
              >
                <Copy className="mr-2 h-4 w-4" />
                Salin Tautan
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleCreate}
                disabled={working}
              >
                <RefreshCw
                  className={cn("mr-2 h-4 w-4", working && "animate-spin")}
                />
                Ganti Tautan
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleRevoke}
                disabled={working}
                className="text-red-600 hover:text-red-700 dark:text-red-400"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Matikan Tautan
              </Button>
            </div>
          </>
        ) : (
          <Button type="button" onClick={handleCreate} disabled={working}>
            <Link2 className="mr-2 h-4 w-4" />
            {working ? "Membuat tautan..." : "Buat Tautan Laporan"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
