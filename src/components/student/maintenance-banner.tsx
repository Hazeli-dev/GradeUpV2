import { useCallback, useEffect, useRef, useState } from "react";
import { Wrench } from "lucide-react";

import { supabase } from "@/lib/supabase";

export const MAINTENANCE_NOTICE_KEY = "maintenance_notice";

export const DEFAULT_MAINTENANCE_MESSAGE =
  "GradeUp sedang dalam pemeliharaan. Beberapa fitur mungkin tidak tersedia untuk sementara.";

export interface MaintenanceNotice {
  enabled: boolean;
  message: string;
}

/** Normalisasi nilai mentah dari system_settings menjadi MaintenanceNotice yang aman dipakai. */
export function parseMaintenanceNotice(value: unknown): MaintenanceNotice {
  if (!value || typeof value !== "object") {
    return { enabled: false, message: DEFAULT_MAINTENANCE_MESSAGE };
  }

  const record = value as Record<string, unknown>;
  const message =
    typeof record.message === "string" && record.message.trim()
      ? record.message.trim()
      : DEFAULT_MAINTENANCE_MESSAGE;

  return { enabled: record.enabled === true, message };
}

async function fetchMaintenanceNotice(): Promise<MaintenanceNotice> {
  const { data, error } = await supabase
    .from("system_settings")
    .select("value")
    .eq("key", MAINTENANCE_NOTICE_KEY)
    .maybeSingle();

  if (error) throw error;

  return parseMaintenanceNotice(data?.value);
}

/**
 * Banner pemeliharaan untuk siswa.
 * Tampil di bagian paling atas (di atas topbar) selama mode pemeliharaan aktif.
 * Tanpa tombol tutup: banner hanya hilang bila admin menonaktifkannya.
 * Gagal memuat pengaturan tidak boleh merusak halaman — banner diam-diam tidak tampil.
 */
export function MaintenanceBanner() {
  const [notice, setNotice] = useState<MaintenanceNotice | null>(null);
  const lastRefreshRef = useRef(0);

  const refresh = useCallback(async () => {
    lastRefreshRef.current = Date.now();
    try {
      const next = await fetchMaintenanceNotice();
      setNotice((previous) =>
        previous &&
        previous.enabled === next.enabled &&
        previous.message === next.message
          ? previous
          : next
      );
    } catch (error) {
      console.error(
        "Gagal memuat pemberitahuan pemeliharaan:",
        error,
      );
    }
  }, []);

  useEffect(() => {
    void refresh();

    // Perubahan admin langsung tercermin tanpa refresh halaman.
    const channel = supabase
      .channel("maintenance-notice")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "system_settings",
          filter: "key=eq.maintenance_notice",
        },
        () => {
          void refresh();
        },
      )
      .subscribe();

    // Cadangan bila Realtime tidak aktif untuk tabel ini: polling
    // 5 menit (Realtime jalur utama) + refetch saat fokus yang
    // dijeda minimal 60 detik agar bolak-balik aplikasi di HP
    // tidak menembak query terus-menerus.
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }, 5 * 60_000);

    const handleFocus = () => {
      if (Date.now() - lastRefreshRef.current > 60_000) {
        void refresh();
      }
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  if (!notice?.enabled) return null;

  return (
    <div
      role="status"
      data-gradeup-top-banner="other"
      className="flex items-center justify-center gap-2 bg-amber-400 px-4 py-2.5 text-center text-sm font-semibold text-amber-950 shadow-sm dark:bg-amber-500 dark:text-amber-950"
    >
      <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0">{notice.message}</p>
    </div>
  );
}
