import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const SNOOZE_KEY = "gradeup-install-banner-snoozed-until";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;
const INSTALLED_KEY = "gradeup-app-installed";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}
function isPhoneOrTablet() {
  // Banner instal hanya untuk HP/tablet (< lg / 1024px), bukan laptop.
  return window.matchMedia("(max-width: 1023.98px)").matches;
}
function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}
function snoozed() {
  try {
    return Date.now() < Number(localStorage.getItem(SNOOZE_KEY) ?? 0);
  } catch {
    return false;
  }
}
function markedInstalled() {
  try {
    return localStorage.getItem(INSTALLED_KEY) === "1";
  } catch {
    return false;
  }
}
function markInstalled() {
  try {
    localStorage.setItem(INSTALLED_KEY, "1");
  } catch {
    /* abaikan */
  }
}

/**
 * Apakah aplikasi sudah terpasang di perangkat ini?
 * - Penanda lokal: pernah dibuka sebagai aplikasi (standalone),
 *   pernah memicu appinstalled, atau pengguna menyatakan sudah punya.
 *   Di Android Chrome penyimpanan PWA dan tab browser seasal sama,
 *   jadi penanda dari aplikasi terbaca juga di browser.
 * - navigator.getInstalledRelatedApps (Chrome Android): memeriksa
 *   related_applications di manifest; inilah deteksi resmi dari tab
 *   browser bahwa PWA-nya sudah terpasang.
 */
async function detectInstalled(): Promise<boolean> {
  if (isStandalone()) {
    markInstalled();
    return true;
  }
  if (markedInstalled()) return true;
  const nav = navigator as {
    getInstalledRelatedApps?: () => Promise<unknown[]>;
  };
  if (typeof nav.getInstalledRelatedApps === "function") {
    try {
      const apps = await nav.getInstalledRelatedApps();
      if (apps.length > 0) {
        markInstalled();
        return true;
      }
    } catch {
      /* browser menolak/tidak mendukung: anggap belum terpasang */
    }
  }
  return false;
}

/**
 * Banner sopan "Instal GradeUp" di area dashboard siswa.
 * - Hanya HP/tablet (< lg): di laptop/desktop banner tidak tampil.
 * - Tidak tampil bila aplikasi sudah terpasang, termasuk saat dibuka
 *   lagi lewat tab browser (deteksi getInstalledRelatedApps +
 *   penanda lokal).
 * - Chrome/Android: muncul hanya bila browser menawarkan
 *   beforeinstallprompt.
 * - iOS Safari (tanpa prompt/deteksi): petunjuk Bagikan -> Tambah ke
 *   Layar Utama, plus tombol "Sudah punya aplikasinya".
 * - Ditutup = diam 30 hari. "Sudah punya aplikasinya" = tidak tampil
 *   lagi di perangkat ini.
 */
export function InstallAppBanner() {
  const { pathname } = useLocation();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (snoozed() || !isPhoneOrTablet()) return;
    let cancelled = false;
    const onPrompt = (event: Event) => {
      event.preventDefault();
      if (!cancelled) setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      markInstalled();
      setDeferred(null);
      setShowIosHint(false);
      setDismissed(true);
    };
    window.addEventListener("appinstalled", onInstalled);
    void detectInstalled().then((installed) => {
      if (cancelled || installed) return;
      window.addEventListener("beforeinstallprompt", onPrompt);
      if (isIos()) setShowIosHint(true);
    });
    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!pathname.startsWith("/dashboard") || dismissed) return null;
  if (!deferred && !showIosHint) return null;

  const close = () => {
    setDismissed(true);
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    } catch {
      /* abaikan */
    }
  };
  const alreadyHaveApp = () => {
    markInstalled();
    setDismissed(true);
  };
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    if (choice.outcome === "accepted") {
      markInstalled();
      setDismissed(true);
    } else {
      close();
    }
  };

  return (
    <div className="fixed inset-x-3 lg:hidden bottom-3 z-50 mx-auto max-w-md rounded-2xl border border-emerald-200 bg-white p-4 shadow-xl dark:border-emerald-900 dark:bg-emerald-950 sm:inset-x-auto sm:right-4 sm:mx-0">
      <div className="flex items-start gap-3">
        <img
          src="/icons/icon-192-v2.png"
          alt=""
          className="h-11 w-11 shrink-0 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-emerald-950 dark:text-emerald-50">
            Instal GradeUp
          </p>
          {deferred ? (
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-emerald-100/80">
              Pasang di layar utama HP-mu, buka GradeUp semudah aplikasi.
            </p>
          ) : (
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs leading-relaxed text-slate-600 dark:text-emerald-100/80">
              Ketuk <Share className="inline h-3.5 w-3.5" aria-label="Bagikan" />
              Bagikan, lalu pilih “Tambah ke Layar Utama”.
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {deferred && (
              <button
                onClick={install}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" /> Instal Sekarang
              </button>
            )}
            <button
              onClick={alreadyHaveApp}
              className="inline-flex items-center rounded-lg px-2.5 py-2 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-900"
            >
              Sudah punya aplikasinya
            </button>
          </div>
        </div>
        <button
          onClick={close}
          aria-label="Tutup tawaran instal"
          className="shrink-0 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-emerald-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
