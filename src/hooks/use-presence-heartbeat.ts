import { useEffect } from "react";

import { supabase } from "@/lib/supabase";

/**
 * Heartbeat "siswa online" yang hemat database/bandwidth.
 *
 * - Hanya pengguna login (anon tidak pernah memanggil RPC).
 * - Sekali saat sesi terdeteksi, lalu tiap 5 menit HANYA saat
 *   tab terlihat. Tab tersembunyi tidak mengirim apa pun; saat
 *   tab kembali terlihat, kirim sekali bila sudah >= 5 menit
 *   sejak kiriman terakhir dari tab ini.
 * - Server (touch_last_seen) tetap men-throttle tulisan maks.
 *   1x per 4 menit per pengguna, jadi banyak tab/perangkat
 *   tidak menggandakan tulisan ke database.
 * - Kegagalan heartbeat diabaikan diam-diam: fitur pantau admin
 *   tidak boleh mengganggu belajar siswa.
 */

const HEARTBEAT_INTERVAL_MS = 5 * 60_000;

export function usePresenceHeartbeat(): void {
  useEffect(() => {
    let cancelled = false;
    let userId: string | null = null;
    let lastSentAt = 0;
    let inFlight = false;

    const send = () => {
      if (
        cancelled ||
        !userId ||
        inFlight ||
        document.visibilityState !== "visible" ||
        Date.now() - lastSentAt < HEARTBEAT_INTERVAL_MS
      ) {
        return;
      }
      inFlight = true;
      lastSentAt = Date.now();
      void (async () => {
        try {
          await supabase.rpc("touch_last_seen");
        } catch {
          // Abaikan: heartbeat gagal tidak boleh mengganggu siswa.
        } finally {
          inFlight = false;
        }
      })();
    };

    const applySession = (nextUserId: string | null) => {
      if (nextUserId !== userId) {
        userId = nextUserId;
        // Pengguna berganti (login/logout): izinkan kirim segera
        // untuk sesi baru, jangan tertahan throttle tab lama.
        lastSentAt = 0;
      }
      send();
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) applySession(data.session?.user?.id ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) applySession(session?.user?.id ?? null);
    });

    const intervalId = window.setInterval(
      send,
      HEARTBEAT_INTERVAL_MS,
    );
    document.addEventListener("visibilitychange", send);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", send);
      subscription.unsubscribe();
    };
  }, []);
}
