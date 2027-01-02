import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, GraduationCap, Loader2, Lock, Mail } from "lucide-react";
import { signIn } from "@/services/auth.service";
import { pesanErrorSiswa } from "@/lib/pesan-error";

/* ------------------------------------------------------------------ */
/* Token gaya (disamakan dengan HomePage)                              */
/* ------------------------------------------------------------------ */

const headingText = "text-slate-950 dark:text-white";

const mutedText = "text-slate-600 dark:text-slate-300";

const inputBase =
  "w-full rounded-xl border border-[#e2eae3] bg-white py-2.5 text-sm text-slate-900 outline-none transition-all duration-300 placeholder:text-slate-400 hover:border-teal-300 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900/80 dark:text-white dark:placeholder:text-slate-500 dark:hover:border-teal-700 dark:focus:border-emerald-400 dark:focus:bg-slate-900 dark:focus:ring-emerald-400/20";

const linkText =
  "font-semibold text-teal-700 transition-colors duration-300 hover:text-teal-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300";

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // ======================================================
  // REDIRECT SETELAH LOGIN
  // ======================================================

  const getSafeRedirect = () => {
    const redirect = searchParams.get("redirect");

    // Tolak backslash, tab, dan karakter kontrol: react-router /
    // browser dapat menormalkannya menjadi URL protokol-relatif
    // (open redirect). Tujuan akhir wajib origin yang sama.
    if (
      !redirect ||
      /[\\\u0000-\u001f\u007f]/.test(redirect) ||
      !redirect.startsWith("/") ||
      redirect.startsWith("//") ||
      redirect.startsWith("/auth/")
    ) {
      return "/dashboard";
    }

    try {
      const url = new URL(redirect, window.location.origin);
      if (url.origin !== window.location.origin) return "/dashboard";
      return `${url.pathname}${url.search}${url.hash}`;
    } catch {
      return "/dashboard";
    }
  };

  // ======================================================
  // PROSES LOGIN EMAIL DAN PASSWORD
  // ======================================================

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (isLoading) return;

    setIsLoading(true);
    setErrorMessage("");

    try {
      const res = await signIn(email.trim(), password);

      if (res?.ok) {
        navigate(getSafeRedirect(), { replace: true });
      } else {
        setErrorMessage(
          res?.message || "Email atau kata sandi salah."
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        pesanErrorSiswa(err, "Terjadi kesalahan yang tidak terduga.")
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ======================================================
  // TAMPILAN LOGIN
  // ======================================================

  return (
    <div className="gu-ops-card flex w-full flex-col space-y-5 bg-white p-6 dark:bg-slate-900 sm:p-7">

      <div className="flex flex-col space-y-4 text-left">
        <div className="gu-icon-chip h-11 w-11">
          <GraduationCap className="h-6 w-6" />
        </div>

        <div className="flex flex-col space-y-2">
          <h1
            className={`text-2xl font-extrabold tracking-tight ${headingText}`}
          >
            Selamat datang kembali
          </h1>

          <p className={`text-sm leading-7 ${mutedText}`}>
            Masuk untuk melanjutkan belajar.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          {errorMessage}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex w-full flex-col space-y-4"
      >
        {/* EMAIL */}

        <div className="flex flex-col space-y-1.5">
          <label
            htmlFor="email"
            className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Email
          </label>

          <div className="relative flex items-center">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 dark:text-slate-500"
            />

            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              placeholder="nama@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading}
              className={`${inputBase} pl-10 pr-3.5`}
            />
          </div>
        </div>

        {/* PASSWORD */}

        <div className="flex flex-col space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="password"
              className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              Kata sandi
            </label>

            <Link to="/forgot-password" className={`text-xs ${linkText}`}>
              Lupa kata sandi?
            </Link>
          </div>

          <div className="relative flex items-center">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 dark:text-slate-500"
            />

            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
              className={`${inputBase} pl-10 pr-11`}
            />

            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors duration-300 hover:bg-emerald-50 hover:text-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-emerald-300"
              aria-label={
                showPassword
                  ? "Sembunyikan kata sandi"
                  : "Tampilkan kata sandi"
              }
              disabled={isLoading}
            >
              {showPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>
        </div>

        {/* TOMBOL LOGIN */}

        <button
          type="submit"
          disabled={isLoading}
          className="flex h-11 w-full items-center justify-center rounded-xl bg-teal-700 text-sm font-bold text-white transition-colors duration-200 hover:bg-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:shadow-emerald-500/10 dark:hover:bg-emerald-400 dark:focus-visible:ring-offset-slate-900"
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Memproses...
            </>
          ) : (
            "Masuk"
          )}
        </button>
      </form>

      {/* LINK REGISTER */}

      <div className="border-t border-slate-200/80 pt-5 dark:border-slate-700/70">
        <p className={`text-center text-sm ${mutedText}`}>
          Belum punya akun?{" "}
          <Link to="/register" className={linkText}>
            Daftar gratis
          </Link>
        </p>
      </div>

      {/* BUKTI NYATA GRADEUP */}
      <div className="rounded-2xl border border-[#e2eae3] bg-[#f5f7f4] p-4 dark:border-slate-700/70 dark:bg-slate-800/60">
        <dl className="grid grid-cols-3 divide-x divide-slate-200 text-center dark:divide-slate-700">
          <div className="px-1">
            <dd className="text-xl font-extrabold tracking-tight text-teal-800 dark:text-emerald-300">
              217
            </dd>
            <dt className={`mt-0.5 text-[11px] font-semibold ${mutedText}`}>
              Kursus SD–SMA
            </dt>
          </div>
          <div className="px-1">
            <dd className="text-xl font-extrabold tracking-tight text-teal-800 dark:text-emerald-300">
              1.305
            </dd>
            <dt className={`mt-0.5 text-[11px] font-semibold ${mutedText}`}>
              Paket ujian
            </dt>
          </div>
          <div className="px-1">
            <dd className="text-xl font-extrabold tracking-tight text-teal-800 dark:text-emerald-300">
              16
            </dd>
            <dt className={`mt-0.5 text-[11px] font-semibold ${mutedText}`}>
              Kursus gratis
            </dt>
          </div>
        </dl>
        <p className="mt-3 border-t border-slate-200 pt-3 text-center text-xs leading-5 text-slate-600 dark:border-slate-700 dark:text-slate-300">
          <strong className="font-bold text-teal-800 dark:text-emerald-300">
            Premium gratis 7 hari
          </strong>{" "}
          tanpa referral, atau{" "}
          <strong className="font-bold text-teal-800 dark:text-emerald-300">
            14 hari
          </strong>{" "}
          lewat referral teman — sampai 21 Januari 2027.
        </p>
      </div>
    </div>
  );
}

export default LoginPage;
