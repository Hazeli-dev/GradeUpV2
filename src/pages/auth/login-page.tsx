import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  BookOpenCheck,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  Target,
} from "lucide-react";
import { signIn } from "@/services/auth.service";

/* ------------------------------------------------------------------ */
/* Token gaya (disamakan dengan HomePage)                              */
/* ------------------------------------------------------------------ */

const headingText = "text-slate-950 dark:text-white";

const mutedText = "text-slate-600 dark:text-slate-300";

const inputBase =
  "w-full rounded-xl border border-slate-200 bg-white/80 py-3 text-sm text-slate-900 outline-none transition-all duration-300 placeholder:text-slate-400 hover:border-teal-300 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900/80 dark:text-white dark:placeholder:text-slate-500 dark:hover:border-teal-700 dark:focus:border-emerald-400 dark:focus:bg-slate-900 dark:focus:ring-emerald-400/15";

const linkText =
  "font-semibold text-teal-700 transition-colors duration-300 hover:text-teal-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300";

/* ------------------------------------------------------------------ */
/* Panel abstrak (sisi hijau) — SVG mandiri, tanpa gambar eksternal    */
/* ------------------------------------------------------------------ */

function PanelAbstrak() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Lapisan dasar: gradasi hijau dalam */}
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-950 via-teal-900 to-emerald-800" />
      <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/70 via-transparent to-emerald-900/20" />

      {/* Gambar abstrak SVG */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 800 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <radialGradient id="cahaya-kiri" cx="25%" cy="18%" r="60%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#34d399" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="cahaya-kanan" cx="85%" cy="82%" r="55%">
            <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.35" />
            <stop offset="60%" stopColor="#2dd4bf" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="garis-alir" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.55" />
            <stop offset="50%" stopColor="#5eead4" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#a7f3d0" stopOpacity="0.05" />
          </linearGradient>
          <pattern id="titik" width="34" height="34" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.6" fill="#ffffff" fillOpacity="0.10" />
          </pattern>
        </defs>

        {/* Cahaya lembut */}
        <rect width="800" height="900" fill="url(#cahaya-kiri)" />
        <rect width="800" height="900" fill="url(#cahaya-kanan)" />
        {/* Pola titik */}
        <rect width="800" height="900" fill="url(#titik)" />

        {/* Garis alir — seperti jalur belajar yang naik */}
        <path
          d="M-40 640 C 180 560, 260 720, 430 620 S 700 480, 860 520"
          fill="none"
          stroke="url(#garis-alir)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M-40 700 C 200 630, 300 780, 470 690 S 720 560, 860 590"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.14"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M-40 580 C 160 500, 280 660, 450 560 S 700 420, 860 460"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.09"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Lingkaran besar (orbit) */}
        <circle cx="640" cy="180" r="150" fill="none" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1.5" />
        <circle cx="640" cy="180" r="104" fill="none" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="1.5" />
        <circle cx="120" cy="760" r="120" fill="none" stroke="#ffffff" strokeOpacity="0.10" strokeWidth="1.5" />

        {/* Titik-titik di jalur (tonggak belajar) */}
        <circle cx="180" cy="600" r="7" fill="#a7f3d0" fillOpacity="0.9" />
        <circle cx="180" cy="600" r="13" fill="none" stroke="#a7f3d0" strokeOpacity="0.5" strokeWidth="1.5" />
        <circle cx="430" cy="620" r="6" fill="#5eead4" fillOpacity="0.9" />
        <circle cx="430" cy="620" r="12" fill="none" stroke="#5eead4" strokeOpacity="0.45" strokeWidth="1.5" />
        <circle cx="680" cy="505" r="8" fill="#ffffff" fillOpacity="0.85" />
        <circle cx="680" cy="505" r="15" fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="1.5" />

        {/* Bentuk kaca mengambang — kartu belajar */}
        <rect x="560" y="300" width="150" height="96" rx="18" fill="#ffffff" fillOpacity="0.07" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
        <rect x="588" y="326" width="94" height="9" rx="4.5" fill="#ffffff" fillOpacity="0.35" />
        <rect x="588" y="346" width="70" height="9" rx="4.5" fill="#ffffff" fillOpacity="0.18" />
        <circle cx="588" cy="372" r="8" fill="#a7f3d0" fillOpacity="0.8" />

        <rect x="90" y="300" width="120" height="76" rx="16" fill="#ffffff" fillOpacity="0.06" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="1" transform="rotate(-6 150 338)" />
        <rect x="118" y="322" width="64" height="8" rx="4" fill="#ffffff" fillOpacity="0.28" transform="rotate(-6 150 338)" />

        {/* Bintang kecil */}
        <path d="M560 140 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z" fill="#ffffff" fillOpacity="0.5" />
        <path d="M240 180 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="#a7f3d0" fillOpacity="0.6" />
        <path d="M700 700 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="#ffffff" fillOpacity="0.4" />
      </svg>

      {/* Vignette halus di tepi bawah supaya teks terbaca */}
      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-emerald-950/60 to-transparent" />
    </div>
  );
}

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

    if (
      redirect &&
      redirect.startsWith("/") &&
      !redirect.startsWith("//") &&
      !redirect.startsWith("/auth/")
    ) {
      return redirect;
    }

    return "/dashboard";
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
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan yang tidak terduga."
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ======================================================
  // TAMPILAN LOGIN
  // ======================================================

  return (
    <div className="flex min-h-dvh w-full bg-slate-50 dark:bg-slate-950">
      {/* ================================================== */}
      {/* PANEL KIRI — BRANDING + ABSTRAK (desktop)          */}
      {/* ================================================== */}
      <aside className="relative hidden w-[46%] shrink-0 overflow-hidden lg:flex lg:flex-col">
        <PanelAbstrak />

        <div className="relative z-10 flex h-full flex-col justify-between p-10 xl:p-12">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white shadow-lg shadow-emerald-950/20 ring-1 ring-white/25 backdrop-blur-md">
              <GraduationCap className="h-6 w-6" />
            </div>
            <span className="text-xl font-black tracking-tight text-white">
              GradeUp
            </span>
          </div>

          {/* Headline + fitur */}
          <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-4">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-100 ring-1 ring-white/20 backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5" />
                Platform belajar SD–SMA
              </span>

              <h2 className="max-w-md text-4xl font-black leading-[1.12] tracking-[-0.03em] text-white xl:text-[2.75rem]">
                Belajar lebih seru,
                <br />
                kapan saja.
              </h2>

              <p className="max-w-md text-[15px] leading-7 text-emerald-100/85">
                Materi interaktif, soal dengan pembahasan, dan tryout
                TKA — semua dalam satu tempat, siap dipakai kapan pun
                kamu butuh.
              </p>
            </div>

            {/* Fitur singkat */}
            <ul className="flex flex-col gap-3">
              <li className="flex items-center gap-3 text-sm font-medium text-emerald-50/95">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/20 backdrop-blur-md">
                  <BookOpenCheck className="h-4 w-4 text-emerald-200" />
                </span>
                700+ modul interaktif dengan pembahasan
              </li>
              <li className="flex items-center gap-3 text-sm font-medium text-emerald-50/95">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/20 backdrop-blur-md">
                  <Target className="h-4 w-4 text-emerald-200" />
                </span>
                Tryout TKA dan paket soal per jenjang
              </li>
            </ul>

            {/* Statistik */}
            <div className="flex items-center gap-8 border-t border-white/15 pt-6">
              <div>
                <p className="text-2xl font-black tracking-tight text-white">700+</p>
                <p className="mt-0.5 text-xs font-medium text-emerald-100/70">Modul belajar</p>
              </div>
              <div>
                <p className="text-2xl font-black tracking-tight text-white">SD–SMA</p>
                <p className="mt-0.5 text-xs font-medium text-emerald-100/70">Semua jenjang</p>
              </div>
              <div>
                <p className="text-2xl font-black tracking-tight text-white">TKA</p>
                <p className="mt-0.5 text-xs font-medium text-emerald-100/70">Tryout siap ujian</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* ================================================== */}
      {/* PANEL KANAN — FORM LOGIN                           */}
      {/* ================================================== */}
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-10 sm:px-6 lg:px-10">
        {/* Dekorasi lembut di sisi form */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl dark:bg-emerald-500/10" />
          <div className="absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-teal-300/20 blur-3xl dark:bg-teal-600/10" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(5,150,105,0.14)_1px,transparent_1.5px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_15%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_15%,transparent_100%)] dark:bg-[radial-gradient(rgba(110,231,183,0.12)_1px,transparent_1.5px)]" />
        </div>

        <div className="relative w-full max-w-md">
          {/* Logo ringkas (hanya di mobile/tablet) */}
          <div className="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className={`text-lg font-black tracking-tight ${headingText}`}>
              GradeUp
            </span>
          </div>

          <div className="relative isolate flex w-full flex-col space-y-6 overflow-hidden rounded-3xl border border-white/80 bg-white/75 p-6 shadow-[0_30px_80px_-40px_rgba(6,78,59,0.45)] ring-1 ring-inset ring-white/60 backdrop-blur-xl transition-colors duration-300 dark:border-emerald-900/40 dark:bg-slate-900/70 dark:shadow-[0_30px_80px_-40px_rgba(16,185,129,0.25)] dark:ring-white/5 sm:p-8">
            {/* Dekorasi dalam kartu */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
            >
              <div className="absolute -right-20 -top-20 h-60 w-60 rounded-full bg-emerald-400/30 blur-3xl dark:bg-emerald-500/15" />
              <div className="absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-teal-300/35 blur-3xl dark:bg-teal-600/15" />
              <div className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent dark:via-emerald-500/40" />
            </div>

            <div className="flex flex-col space-y-4 text-left">
              <div className="hidden h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29] dark:shadow-emerald-500/20 lg:flex">
                <GraduationCap className="h-6 w-6" />
              </div>

              <div className="flex flex-col space-y-2">
                <h1
                  className={`text-3xl font-black tracking-[-0.04em] ${headingText}`}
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
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium leading-6 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-500"
                />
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
                  className="text-sm font-semibold text-slate-700 dark:text-slate-200"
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
                    className="text-sm font-semibold text-slate-700 dark:text-slate-200"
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
                className="group relative flex h-12 w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-r from-teal-700 via-emerald-700 to-teal-700 bg-[length:200%_100%] bg-left text-sm font-bold text-white shadow-lg shadow-teal-700/25 transition-all duration-500 hover:-translate-y-0.5 hover:bg-right hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:from-emerald-500 dark:via-emerald-400 dark:to-emerald-500 dark:text-slate-950 dark:shadow-emerald-500/10 dark:hover:bg-right dark:focus-visible:ring-offset-slate-900"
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
              <p className="mt-3 text-center text-xs leading-5 text-slate-400 dark:text-slate-500">
                Dengan masuk, kamu menyetujui Syarat &amp; Ketentuan serta
                Kebijakan Privasi GradeUp.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default LoginPage;
