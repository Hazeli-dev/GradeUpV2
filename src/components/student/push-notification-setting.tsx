import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  disablePush,
  enablePush,
  getPushStatus,
  type PushStatus,
} from "@/lib/push-notifications";

const TEXT: Record<PushStatus, string> = {
  unsupported:
    "Browser ini belum mendukung notifikasi push. Di iPhone/iPad, instal GradeUp ke Layar Utama dulu, lalu buka dari ikonnya.",
  denied:
    "Izin notifikasi ditolak browser. Aktifkan lewat pengaturan situs di browser, lalu kembali ke sini.",
  active:
    "Aktif di perangkat ini. Pengingat belajar dan Premium berakhir dikirim lewat notifikasi (maksimal sekali seminggu untuk pengingat belajar).",
  inactive:
    "Belum aktif. Bila diaktifkan, pengingat belajar dikirim lewat notifikasi perangkat ini menggantikan email.",
};

export function PushNotificationSetting() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPushStatus().then(setStatus).catch(() => setStatus("unsupported"));
  }, []);

  async function toggle() {
    if (!status || busy) return;
    setBusy(true);
    try {
      const next = status === "active" ? await disablePush() : await enablePush();
      setStatus(next);
      if (next === "active") toast.success("Notifikasi push diaktifkan.");
      if (next === "inactive") toast.success("Notifikasi push dimatikan.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  }

  if (status === null) return null;
  const canToggle = status === "active" || status === "inactive";
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        {status === "active" ? (
          <Bell className="mt-0.5 h-5 w-5 text-emerald-600" />
        ) : (
          <BellOff className="mt-0.5 h-5 w-5 text-muted-foreground" />
        )}
        <div>
          <p className="font-medium">Notifikasi push di perangkat ini</p>
          <p className="text-sm text-muted-foreground">{TEXT[status]}</p>
        </div>
      </div>
      {canToggle ? (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void toggle()}>
          {busy ? "Memproses..." : status === "active" ? "Matikan" : "Aktifkan"}
        </Button>
      ) : null}
    </div>
  );
}
