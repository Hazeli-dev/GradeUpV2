import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { PushPermissionDialog } from "@/components/shared/push-permission-dialog";
import {
  disablePush,
  getPushStatus,
  syncPushSubscription,
  type PushRole,
  type PushStatus,
} from "@/lib/push-notifications";
import { pesanErrorSiswa } from "@/lib/pesan-error";

const TEXT: Record<PushRole, Record<PushStatus, string>> = {
  student: {
    unsupported:
      "Browser ini belum mendukung notifikasi push. Di iPhone/iPad, instal GradeUp ke Layar Utama dulu, lalu buka dari ikonnya.",
    denied:
      "Izin notifikasi ditolak/diblokir. Buka Pengaturan HP → Aplikasi → browser/GradeUp → Notifikasi → Izinkan, atau ikon gembok di kolom alamat browser → Izin situs → Notifikasi → Izinkan, lalu kembali ke sini.",
    active:
      "Aktif untuk akun siswa ini di perangkat ini: pengingat belajar, Premium berakhir, dan transaksi berhasil.",
    inactive:
      "Belum aktif untuk akun ini. Bila diaktifkan, notifikasi siswa dikirim ke perangkat ini.",
  },
  admin: {
    unsupported:
      "Browser ini belum mendukung notifikasi push. Di iPhone/iPad, instal GradeUp ke Layar Utama dulu, lalu buka dari ikonnya.",
    denied:
      "Izin notifikasi ditolak/diblokir. Buka Pengaturan HP → Aplikasi → browser/GradeUp → Notifikasi → Izinkan, atau ikon gembok di kolom alamat browser → Izin situs → Notifikasi → Izinkan, lalu kembali ke sini.",
    active:
      "Aktif untuk akun admin ini di perangkat ini: chat murid, pengguna baru mendaftar, dan transaksi berhasil.",
    inactive:
      "Belum aktif untuk akun admin ini. Bila diaktifkan, notifikasi kebutuhan admin dikirim ke perangkat ini.",
  },
};

export function PushNotificationSetting({
  role = "student",
}: {
  role?: PushRole;
}) {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    // Samakan ikatan perangkat dengan akun yang sedang login.
    syncPushSubscription()
      .then(setStatus)
      .catch(() => getPushStatus().then(setStatus).catch(() => setStatus("unsupported")));
  }, []);

  async function turnOff() {
    if (busy) return;
    setBusy(true);
    try {
      setStatus(await disablePush());
      toast.success("Notifikasi dimatikan di perangkat ini.");
    } catch (error) {
      toast.error(pesanErrorSiswa(error, "Terjadi kesalahan."));
    } finally {
      setBusy(false);
    }
  }

  if (status === null) return null;
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        {status === "active" ? (
          <Bell className="mt-0.5 h-5 w-5 text-emerald-600" />
        ) : (
          <BellOff className="mt-0.5 h-5 w-5 text-muted-foreground" />
        )}
        <div>
          <p className="font-medium">Notifikasi di perangkat ini</p>
          <p className="text-sm text-muted-foreground">{TEXT[role][status]}</p>
        </div>
      </div>
      {status === "active" ? (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void turnOff()}>
          {busy ? "Memproses..." : "Matikan"}
        </Button>
      ) : status === "inactive" || status === "denied" ? (
        <Button type="button" variant="outline" onClick={() => setDialogOpen(true)}>
          Aktifkan
        </Button>
      ) : null}
      <PushPermissionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        role={role}
        onStatus={setStatus}
      />
    </div>
  );
}
