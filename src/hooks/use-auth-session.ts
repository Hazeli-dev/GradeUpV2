import { useEffect, useState } from "react";

import { supabase } from "@/lib/supabase";

/**
 * Status login untuk tombol publik (hero/header/CTA beranda).
 *
 * Nilai awal ditebak sinkron dari token Supabase di localStorage
 * agar pengguna yang sudah login tidak melihat kedip
 * "Mulai Belajar Gratis" sebelum sesi terverifikasi, lalu
 * dikoreksi oleh getSession + onAuthStateChange.
 */
function hasStoredSession(): boolean {
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
        return true;
      }
    }
  } catch {
    // localStorage tidak tersedia: anggap pengunjung.
  }
  return false;
}

export function useAuthSession(): boolean {
  const [loggedIn, setLoggedIn] = useState<boolean>(() =>
    typeof window === "undefined" ? false : hasStoredSession(),
  );

  useEffect(() => {
    let cancelled = false;

    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setLoggedIn(Boolean(data.session?.user));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) setLoggedIn(Boolean(session?.user));
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  return loggedIn;
}
