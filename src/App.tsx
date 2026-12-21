
import { Component, type ReactNode } from "react";
import { BrowserRouter } from "react-router-dom";
import { AppRoutes } from "@/routes";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/utils/theme-provider";
import { UpgradeProvider } from "@/hooks/use-upgrade-modal";
import { GuestGateProvider } from "@/hooks/use-guest-gate";
import { InstallAppBanner } from "@/components/shared/install-app-banner";
import { usePresenceHeartbeat } from "@/hooks/use-presence-heartbeat";
import {
  isChunkLoadError,
  reloadOnceForNewVersion,
} from "@/lib/chunk-reload";

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  chunkReloading: boolean;
}

class SafeErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    chunkReloading: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, chunkReloading: false };
  }

  public componentDidCatch(error: Error, errorInfo: any) {
    console.error("[GradeUp] Error Halaman:", error, errorInfo);
    // Chunk basi setelah deploy: muat ulang versi baru sekali,
    // jangan tampilkan layar error ke user.
    if (isChunkLoadError(error)) {
      // Hanya tampilkan "Memuat versi terbaru" bila muat ulang benar
      // terjadi. Bila anti-loop menolak (baru saja muat ulang dan
      // versi baru pun gagal), tampilkan layar error + tombol muat
      // ulang manual, jangan menggantung di teks memuat selamanya.
      this.setState({ chunkReloading: reloadOnceForNewVersion() });
    }
  }

  public render() {
    if (this.state.hasError && this.state.chunkReloading) {
      // Sedang memuat ulang versi baru (lihat componentDidCatch).
      return (
        <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 text-center">
          <p className="text-sm text-muted-foreground">
            Memuat versi terbaru GradeUp…
          </p>
        </div>
      );
    }
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-4 text-center">
          <div className="max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-lg">
            <h2 className="text-xl font-bold text-foreground">
              Terjadi Kesalahan Aplikasi
            </h2>

            <p className="text-sm text-muted-foreground">
              Aplikasi mengalami masalah saat memuat komponen.
            </p>

            <button
              onClick={() => {
                this.setState({ hasError: false, error: null, chunkReloading: false });
                window.location.reload();
              }}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-600"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

/** Heartbeat siswa online: hanya login, ~5 menit, tab terlihat. */
function PresenceHeartbeat() {
  usePresenceHeartbeat();
  return null;
}

export function App() {
  return (
    <SafeErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <GuestGateProvider>
            <UpgradeProvider>
              <AppRoutes />
              <PresenceHeartbeat />
              <InstallAppBanner />
              <Toaster position="top-right" richColors />
            </UpgradeProvider>
          </GuestGateProvider>
        </BrowserRouter>
      </ThemeProvider>
    </SafeErrorBoundary>
  );
}

export default App;
