import { useState } from "react";
import { BellRing, Settings } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  enablePush,
  type PushRole,
  type PushStatus,
} from "@/lib/push-notifications";
import { pesanErrorSiswa } from "@/lib/pesan-error";

const ROLE_TEXT: Record<PushRole, string> = {
  admin:
    "Sebagai admin, kamu menerima notifikasi saat murid mengirim chat, pengguna baru mendaftar, dan transaksi berhasil.",
  student:
    "Sebagai siswa, kamu menerima notifikasi pengingat belajar, Premium berakhir, dan transaksi berhasil.",
};

/**
 * Pop-up "Izinkan notifikasi" di dalam aplikasi, seperti aplikasi
 * umumnya. Tombol Izinkan di sini yang kemudian memicu izin
 * notifikasi browser/HP. Bila izin ditolak/diblokir, tampil
 * petunjuk membuka pengaturan HP/browser.
 */
export function PushPermissionDialog({
  open,
  onOpenChange,
  role,
  onStatus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: PushRole;
  onStatus: (status: PushStatus) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  async function allow() {
    if (busy) return;
    setBusy(true);
    try {
      const next = await enablePush();
      onStatus(next);
      if (next === "active") {
        toast.success("Notifikasi diaktifkan untuk akun ini.");
        onOpenChange(false);
      } else if (next === "denied") {
        setDenied(true);
      } else {
        onOpenChange(false);
      }
    } catch (error) {
      toast.error(pesanErrorSiswa(error, "Terjadi kesalahan."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setDenied(false);
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
        <DialogHeader>
          <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <BellRing className="h-5 w-5" />
          </span>
          <DialogTitle className="text-left">Izinkan notifikasi</DialogTitle>
          <DialogDescription className="text-left leading-6">
            {ROLE_TEXT[role]} Notifikasi mengikuti akun yang sedang login di
            perangkat ini.
          </DialogDescription>
        </DialogHeader>

        {denied ? (
          <div className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p className="flex items-start gap-2">
              <Settings className="mt-1 h-4 w-4 shrink-0" />
              Izin notifikasi sedang ditolak/diblokir, jadi GradeUp tidak bisa
              memintanya lagi dari sini. Buka pengaturannya:
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Di HP: Pengaturan → Aplikasi → browser/GradeUp → Notifikasi →
                aktifkan Izinkan.
              </li>
              <li>
                Di browser: ketuk ikon gembok/setelan di kolom alamat → Izin
                situs → Notifikasi → Izinkan.
              </li>
              <li>Kembali ke halaman ini lalu tekan Izinkan lagi.</li>
            </ol>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Nanti saja
              </Button>
              <Button type="button" disabled={busy} onClick={() => void allow()}>
                {busy ? "Memproses..." : "Coba lagi"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Nanti saja
            </Button>
            <Button type="button" disabled={busy} onClick={() => void allow()}>
              {busy ? "Memproses..." : "Izinkan"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
