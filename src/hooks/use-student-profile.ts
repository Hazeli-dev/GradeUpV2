import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type StudentProfileInfo = {
  name: string;
  email: string;
  avatarUrl: string | null;
};

type AuthUserLike = {
  id: string;
  email?: string | null;
  user_metadata?: {
    full_name?: unknown;
    name?: unknown;
  } | null;
};

function metaString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Identitas siswa yang sedang login (nama, email, avatar) untuk
 * topbar. Mengikuti pola useStudentMembership: dimuat saat mount,
 * dimuat ulang saat status auth berubah dan saat tab kembali
 * terlihat. Halaman Pengaturan mengirim event
 * "gradeup:avatar-changed" setelah avatar disimpan supaya topbar
 * langsung berubah tanpa reload.
 */
export function useStudentProfile(): StudentProfileInfo {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    null
  );
  const lastLoadRef = useRef(0);

  const loadProfile = useCallback(
    async (sessionUser?: AuthUserLike | null) => {
      lastLoadRef.current = Date.now();
      try {
        let user: AuthUserLike | null;

        if (sessionUser === undefined) {
          const {
            data: { user: authUser },
            error,
          } = await supabase.auth.getUser();

          if (error) throw error;

          user = authUser;
        } else {
          user = sessionUser;
        }

        if (!user) {
          setName("");
          setEmail("");
          setAvatarUrl(null);
          return;
        }

        const { data, error } = await supabase
          .from("profiles")
          .select("full_name, name, email, avatar_url")
          .eq("id", user.id)
          .maybeSingle();

        if (error) throw error;

        setName(
          data?.full_name ||
            data?.name ||
            metaString(user.user_metadata?.full_name) ||
            metaString(user.user_metadata?.name) ||
            ""
        );
        setEmail(data?.email || user.email || "");
        setAvatarUrl(data?.avatar_url ?? null);
      } catch (error) {
        // Gagal memuat profil tidak boleh merusak layout:
        // topbar tetap tampil dengan nilai terakhir/kosong.
        console.error("Gagal memuat profil siswa:", error);
      }
    },
    []
  );

  useEffect(() => {
    void loadProfile();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // Sesi awal sudah dimuat loadProfile() di atas;
      // INITIAL_SESSION hanya akan mengulang query yang sama.
      if (event === "INITIAL_SESSION") return;
      void loadProfile(session?.user ?? null);
    });

    const handleVisibilityChange = () => {
      // Hanya muat ulang bila sudah lewat 5 menit sejak
      // pemuatan terakhir, bukan setiap kembali ke tab.
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastLoadRef.current > 5 * 60_000
      ) {
        void loadProfile();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    const handleAvatarChanged = (event: Event) => {
      const detail = (
        event as CustomEvent<string | null>
      ).detail;
      setAvatarUrl(detail ?? null);
    };

    window.addEventListener(
      "gradeup:avatar-changed",
      handleAvatarChanged
    );

    return () => {
      subscription.unsubscribe();

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      window.removeEventListener(
        "gradeup:avatar-changed",
        handleAvatarChanged
      );
    };
  }, [loadProfile]);

  return {
    name,
    email,
    avatarUrl,
  };
}
