
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type MembershipStatus = {
  isPremium: boolean | null;
  isLoading: boolean;
  userId: string | null;
  /** Tanggal akhir Premium (ISO) bila pernah Premium, else null. */
  premiumUntil: string | null;
  /** plan mentah profil ("Premium"/"Free"/null) untuk label status. */
  plan: string | null;
};

export function useStudentMembership(): MembershipStatus {
  const [isPremium, setIsPremium] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [premiumUntil, setPremiumUntil] = useState<string | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const lastCheckRef = useRef(0);

  const checkMembership = useCallback(
    async (currentUserId: string | null | undefined = undefined) => {
      lastCheckRef.current = Date.now();
      try {
        let id: string | null = null;

        if (currentUserId === undefined) {
          const {
            data: { user },
            error,
          } = await supabase.auth.getUser();

          if (error) throw error;

          id = user?.id ?? null;
        } else {
          id = currentUserId;
        }

        setUserId(id);

        if (!id) {
          setIsPremium(null);
          setPremiumUntil(null);
          setPlan(null);
          return;
        }

        const { data, error } = await supabase
          .from("profiles")
          .select("plan, is_premium, premium_until")
          .eq("id", id)
          .maybeSingle();

        if (error) throw error;

        const premiumUntil = data?.premium_until
          ? new Date(data.premium_until).getTime()
          : 0;

        const activePremium =
          data?.plan === "Premium" &&
          data?.is_premium === true &&
          Number.isFinite(premiumUntil) &&
          premiumUntil > Date.now();

        setIsPremium(activePremium);
        setPremiumUntil(data?.premium_until ?? null);
        setPlan(data?.plan ?? null);
      } catch (error) {
        console.error("Gagal memeriksa membership:", error);
        setIsPremium(null);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void checkMembership();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // Sesi awal sudah diperiksa checkMembership() di atas;
      // INITIAL_SESSION hanya akan mengulang query yang sama.
      if (event === "INITIAL_SESSION") return;
      setIsLoading(true);
      void checkMembership(session?.user?.id ?? null);
    });

    const handleVisibilityChange = () => {
      // Bolak-balik aplikasi di HP tidak perlu query ulang:
      // hanya periksa lagi bila sudah lewat 5 menit.
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastCheckRef.current > 5 * 60_000
      ) {
        setIsLoading(true);
        void checkMembership();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      subscription.unsubscribe();

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [checkMembership]);

  return {
    isPremium,
    isLoading,
    userId,
    premiumUntil,
    plan,
  };
}
