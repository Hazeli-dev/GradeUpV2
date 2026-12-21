import { useCallback, useEffect, useRef, useState } from "react";
import { Radio } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { initials } from "@/utils/format";
import { cn } from "@/lib/utils";

/**
 * Panel Siswa Online di Overview Admin.
 *
 * Label jujur: ini BUKAN koneksi real-time. Siswa terhitung
 * "online" bila heartbeat terakhirnya <= 5 menit (browser siswa
 * mengirim ~5 menit sekali saat tab terlihat), dan "aktif
 * 15 menit" bila heartbeat terakhir <= 15 menit. Siswa yang
 * baru menutup tab tetap terhitung sampai jendelanya lewat.
 *
 * Hemat: satu RPC kecil (hitungan + maks. 50 baris) tiap
 * 30 detik, hanya saat tab admin terlihat.
 */

type OnlineStudent = {
  id: string;
  name: string;
  classLabel: string;
  lastSeenAt: string;
};

type OnlineData = {
  generatedAt: string | null;
  online5m: number;
  active15m: number;
  students: OnlineStudent[];
};

const emptyData: OnlineData = {
  generatedAt: null,
  online5m: 0,
  active15m: 0,
  students: [],
};

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalize(raw: Record<string, unknown>): OnlineData {
  const students = Array.isArray(raw.students) ? raw.students : [];
  return {
    generatedAt:
      typeof raw.generated_at === "string" && raw.generated_at
        ? raw.generated_at
        : null,
    online5m: num(raw.online_5m),
    active15m: num(raw.active_15m),
    students: students.map((point) => {
      const item = (point ?? {}) as Record<string, unknown>;
      return {
        id: String(item.id ?? ""),
        name: String(item.name ?? "Siswa GradeUp"),
        classLabel: String(item.class_label ?? "Kelas belum diisi"),
        lastSeenAt: String(item.last_seen_at ?? ""),
      };
    }),
  };
}

/** "baru saja" / "3 menit lalu" dihitung dari jam server. */
function relativeLabel(
  lastSeenAt: string,
  generatedAt: string | null,
): string {
  const seen = new Date(lastSeenAt).getTime();
  const now = generatedAt
    ? new Date(generatedAt).getTime()
    : Date.now();
  if (Number.isNaN(seen) || Number.isNaN(now)) {
    return "terakhir aktif tidak diketahui";
  }
  const diffMinutes = Math.max(
    0,
    Math.floor((now - seen) / 60_000),
  );
  if (diffMinutes < 1) return "baru saja";
  return `${diffMinutes} menit lalu`;
}

function isOnline(
  lastSeenAt: string,
  generatedAt: string | null,
): boolean {
  const seen = new Date(lastSeenAt).getTime();
  const now = generatedAt
    ? new Date(generatedAt).getTime()
    : Date.now();
  if (Number.isNaN(seen) || Number.isNaN(now)) return false;
  return now - seen <= 5 * 60_000;
}

export function OnlineStudentsPanel() {
  const [data, setData] = useState<OnlineData>(emptyData);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const load = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const { data: result, error: rpcError } = await supabase.rpc(
        "get_admin_online_students",
      );
      if (rpcError) {
        const message = rpcError.message || "";
        setError(
          rpcError.code === "PGRST202" ||
            /get_admin_online_students/i.test(message)
            ? "Siswa online belum tersedia di database. Fungsi get_admin_online_students belum diterapkan."
            : `Gagal memuat siswa online: ${message}`,
        );
      } else if (result && typeof result === "object") {
        setData(normalize(result as Record<string, unknown>));
        setError(null);
      } else {
        setError("Data siswa online tidak diterima dari server.");
      }
    } catch (err) {
      setError(
        `Gagal memuat siswa online: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      inFlightRef.current = false;
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load();
      }
    }, 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };
    document.addEventListener(
      "visibilitychange",
      onVisibilityChange,
    );
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener(
        "visibilitychange",
        onVisibilityChange,
      );
    };
  }, [load]);

  return (
    <Card className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 shadow-[0_16px_44px_-28px_rgba(15,118,110,0.35)] backdrop-blur-sm dark:border-slate-700/70 dark:bg-slate-900/85">
      <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-emerald-200/50 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-slate-800/40">
        <CardTitle className="flex items-center gap-2">
          <Radio className="h-5 w-5 text-teal-700 dark:text-emerald-300" />
          Siswa Online
        </CardTitle>
        <Badge variant={data.online5m > 0 ? "default" : "muted"}>
          {data.online5m.toLocaleString("id-ID")} online
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-3xl font-bold tracking-tight">
            {data.online5m.toLocaleString("id-ID")} siswa
            <span className="text-muted-foreground">
              {" "}
              / {data.active15m.toLocaleString("id-ID")} aktif
              15 menit
            </span>
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Online berarti aktivitas terakhir siswa tercatat dalam
          5 menit terakhir (sinyal dikirim berkala saat tab
          siswa terlihat), bukan koneksi real-time. Diperbarui
          otomatis tiap 30 detik saat tab ini terlihat.
        </p>

        {error ? (
          <p className="rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200">
            {error}
            {loaded && data.students.length > 0
              ? " Menampilkan data terakhir yang berhasil dimuat."
              : ""}
          </p>
        ) : null}

        {!loaded ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Memuat siswa online…
          </p>
        ) : data.students.length > 0 ? (
          <div className="space-y-1">
            {data.students.map((student) => {
              const online = isOnline(
                student.lastSeenAt,
                data.generatedAt,
              );
              return (
                <div
                  key={student.id}
                  className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors duration-200 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30"
                >
                  <span className="relative shrink-0">
                    <Avatar className="h-9 w-9 ring-2 ring-emerald-200/70 dark:ring-emerald-900/60">
                      <AvatarFallback>
                        {initials(student.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900",
                        online
                          ? "bg-emerald-500"
                          : "bg-amber-400",
                      )}
                    />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {student.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {student.classLabel}
                    </p>
                  </div>

                  <Badge
                    variant={online ? "default" : "outline"}
                    className={cn(
                      "shrink-0",
                      !online &&
                        "border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-300",
                    )}
                  >
                    {online ? "Online" : "Aktif"}{" "}
                    {relativeLabel(
                      student.lastSeenAt,
                      data.generatedAt,
                    )}
                  </Badge>
                </div>
              );
            })}
            {data.active15m > data.students.length ? (
              <p className="pt-2 text-center text-xs text-muted-foreground">
                Menampilkan {data.students.length} siswa
                terakhir aktif dari{" "}
                {data.active15m.toLocaleString("id-ID")} siswa
                aktif 15 menit.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Belum ada siswa yang tercatat aktif dalam 15 menit
            terakhir. Siswa yang sedang login akan muncul di
            sini.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
