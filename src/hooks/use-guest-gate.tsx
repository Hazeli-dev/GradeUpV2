
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface GuestGateContextValue {
  requireLogin: (activity?: string, redirect?: string) => void;
}

const defaultContextValue: GuestGateContextValue = {
  requireLogin: () => {},
};

const GuestGateContext = createContext<GuestGateContextValue>(
  defaultContextValue
);

export function GuestGateProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [activity, setActivity] = useState("mengakses fitur ini");
  const [redirectPath, setRedirectPath] = useState("/dashboard");

  const requireLogin = useCallback(
    (a?: string, redirect?: string) => {
      // Hanya izinkan tujuan internal agar tidak terjadi external redirect.
      const safeRedirect =
        redirect &&
        redirect.startsWith("/") &&
        !redirect.startsWith("//")
          ? redirect
          : "/dashboard";

      // Sesi login harus dikenali di halaman publik: pengguna yang
      // sudah masuk (mis. membuka katalog lalu klik materi) langsung
      // diarahkan ke tujuannya, bukan diminta masuk lagi. Gerbang
      // Premium/akses materi tetap dijaga halaman tujuan + RLS.
      // Dialog hanya untuk pengunjung yang benar-benar belum login
      // (atau sesi gagal diperiksa).
      void supabase.auth
        .getSession()
        .then(({ data, error }) => {
          if (!error && data.session?.user) {
            setOpen(false);
            navigate(safeRedirect);
            return;
          }
          setActivity(a ?? "mengakses fitur ini");
          setRedirectPath(safeRedirect);
          setOpen(true);
        })
        .catch(() => {
          setActivity(a ?? "mengakses fitur ini");
          setRedirectPath(safeRedirect);
          setOpen(true);
        });
    },
    [navigate]
  );

  const value = useMemo(
    () => ({ requireLogin }),
    [requireLogin]
  );

  const loginUrl = `/login?redirect=${encodeURIComponent(redirectPath)}`;

  return (
    <GuestGateContext.Provider value={value}>
      {children}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-soft text-primary dark:text-accent">
            <Lock className="h-6 w-6" />
          </div>

          <DialogHeader className="items-center pr-0 text-center">
            <DialogTitle>Masuk untuk melanjutkan</DialogTitle>
            <DialogDescription>
              Anda perlu masuk ke akun GradeUp untuk {activity}. Belum punya
              akun? Daftar gratis dalam hitungan menit.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="sm:justify-center">
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Nanti saja
            </Button>

            <Button asChild variant="soft">
              <Link
                to="/register"
                onClick={() => setOpen(false)}
              >
                Daftar Gratis
              </Link>
            </Button>

            <Button asChild>
              <Link
                to={loginUrl}
                onClick={() => setOpen(false)}
              >
                Masuk
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </GuestGateContext.Provider>
  );
}

export function useGuestGate() {
  const ctx = useContext(GuestGateContext);
  return ctx || defaultContextValue;
}

export default GuestGateProvider;
