import { useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { signIn } from "@/services/auth.service";

/* ------------------------------------------------------------------ */
/* Token gaya (disamakan dengan HomePage)                              */
/* ------------------------------------------------------------------ */

const headingText = "text-slate-950 dark:text-white";
const mutedText = "text-slate-600 dark:text-slate-300";

const inputBase =
  "w-full rounded-xl border bg-white/80 py-3 text-sm text-slate-900 outline-none transition-all duration-300 placeholder:text-slate-400 focus:bg-white focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-900/80 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-900";

const inputNormal =
  "border-slate-200 hover:border-teal-300 focus:border-emerald-500 focus:ring-emerald-500/25 dark:border-slate-700 dark:hover:border-teal-700 dark:focus:border-emerald-400 dark:focus:ring-emerald-400/20";

const inputInvalid =
  "border-red-400 hover:border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-500/70 dark:focus:border-red-400 dark:focus:ring-red-400/20";

const linkText =
  "font-semibold text-teal-700 transition-colors duration-300 hover:text-teal-800 hover:underline dark:text-emerald-400 dark:hover:text-emerald-300";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ------------------------------------------------------------------ */
/* Seni abstrak panel kanan: garis kontur + jalur belajar              */
/* ------------------------------------------------------------------ */

// Garis kontur ala peta topografi, dibuat sekali saat modul dimuat.
const CONTOURS = Array.from({ length: 26 }, (_, i) => {
  const base = 30 + i * 36;
  let d = "";
  for (let x = -20; x <= 620; x += 16) {
    const y =
      base +
      Math.sin(x * 0.011 + i * 0.32) * 34 +
      Math.sin(x * 0.027 - i * 0.2) * 12 +
      Math.cos(i * 0.25) * 18 * (x / 600);
    d += `${x === -20 ? "M" : "L"}${x} ${y.toFixed(1)} `;
  }
  return { d, major: i % 5 === 0 };
});

const JOURNEY_PATH =
  "M40 740 C200 700 220 520 330 470 S480 300 560 140";

function ShowcasePanel() {
  return (
    <aside
      aria-hidden="true"
      className="relative hidden overflow-hidden bg-gradient-to-br from-teal-900 via-emerald-950 to-slate-950 lg:block"
    >
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .lp-draw {
            stroke-dasharray: 1;
            stroke-dashoffset: 1;
            animation: lp-draw 2.4s cubic-bezier(.65,0,.35,1) .3s forwards;
          }
          .lp-node {
            opacity: 0;
            transform-box: fill-box;
            transform-origin: center;
            animation: lp-pop .5s ease-out forwards;
          }
          .lp-node-1 { animation-delay: .3s; }
          .lp-node-2 { animation-delay: 1.3s; }
          .lp-node-3 { animation-delay: 2.5s; }
          .lp-pulse {
            transform-box: fill-box;
            transform-origin: center;
            animation: lp-pulse 3s ease-out 3s infinite;
          }
        }
        @keyframes lp-draw { to { stroke-dashoffset: 0; } }
        @keyframes lp-pop {
          from { opacity: 0; transform: scale(.4); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes lp-pulse {
          0% { opacity: .55; transform: scale(1); }
          100% { opacity: 0; transform: scale(2.6); }
        }
      `}</style>

      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 600 900"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="lp-glow-a" cx="85%" cy="12%" r="55%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="lp-glow-b" cx="5%" cy="95%" r="60%">
            <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lp-journey" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#ecfdf5" stopOpacity="1" />
          </linearGradient>
          <filter id="lp-grain" x="0" y="0" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.85"
              numOctaves="2"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>

        <rect width="600" height="900" fill="url(#lp-glow-a)" />
        <rect width="600" height="900" fill="url(#lp-glow-b)" />

        {/* Kontur */}
        <g fill="none" strokeLinejoin="round">
          {CONTOURS.map((c, i) => (
            <path
              key={i}
              d={c.d}
              stroke="#a7f3d0"
              strokeOpacity={c.major ? 0.26 : 0.1}
              strokeWidth={c.major ? 1.2 : 0.8}
            />
          ))}
        </g>

        {/* Jalur belajar: satu-satunya elemen yang bergerak */}
        <path
          d={JOURNEY_PATH}
          pathLength={1}
          className="lp-draw"
          fill="none"
          stroke="url(#lp-journey)"
          strokeWidth="3"
          strokeLinecap="round"
        />

        <circle className="lp-node lp-node-1" cx="40" cy="740" r="6" fill="#6ee7b7" />
        <circle className="lp-node lp-node-2" cx="330" cy="470" r="8" fill="#a7f3d0" />
        <g className="lp-node lp-node-3">
          <circle className="lp-pulse" cx="560" cy="140" r="12" fill="#ecfdf5" />
          <circle cx="560" cy="140" r="18" fill="#ecfdf5" fillOpacity="0.14" />
          <circle cx="560" cy="140" r="9" fill="#ecfdf5" />
        </g>

        {/* Grain halus supaya gradien tidak terlihat "plastik" */}
        <rect
          width="600"
          height="900"
          filter="url(#lp-grain)"
          opacity="0.09"
          style={{ mixBlendMode: "overlay" }}
        />
      </svg>

      {/* Kaca + teks */}
      <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-emerald-200 ring-1 ring-inset ring-white/20 backdrop-blur">
          <GraduationCap className="h-5 w-5" />
        </div>

        <div className="max-w-md">
          <p className="text-4xl font-black leading-[1.1] tracking-[-0.04em] text-white xl:text-5xl">
            Belajar lebih terarah, satu langkah setiap hari.
          </p>
          <p className="mt-5 max-w-sm text-base leading-7 text-emerald-100/75">
            Lanjutkan dari materi terakhirmu dan pantau perkembanganmu di satu
            tempat.
          </p>
        </div>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Halaman login                                                       */
/* ------------------------------------------------------------------ */

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");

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

  const redirectTarget = getSafeRedirect();
  const cameFromProtectedPage = redirectTarget !== "/dashboard";

  // ======================================================
  // VALIDASI SISI KLIEN
  // ======================================================

  const validateEmail = (value: string) => {
    const v = value.trim();
    if (!v) return "Email wajib diisi.";
    if (!EMAIL_PATTERN.test(v)) return "Format email belum benar, contoh: nama@email.com.";
    return "";
  };

  const validatePassword = (value: string) =>
    value ? "" : "Kata sandi wajib diisi.";

  const detectCapsLock = (e: KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState("CapsLock"));
  };

  // ======================================================
  // PROSES LOGIN EMAIL DAN PASSWORD
  // ======================================================

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (isLoading) return;

    const eErr = validateEmail(email);
    const pErr = validatePassword(password);
    setEmailError(eErr);
    setPasswordError(pErr);
    setErrorMessage("");

    if (eErr) {
      emailRef.current?.focus();
      return;
    }
    if (pErr) {
      passwordRef.current?.focus();
      return;
    }

    setIsLoading(true);

    try {
      const res = await signIn(email.trim(), password);

      if (res?.ok) {
        navigate(redirectTarget, { replace: true });
      } else {
        setErrorMessage(res?.message || "Email atau kata sandi salah.");
        passwordRef.current?.select();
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
    <div className="grid min-h-dvh w-full bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] dark:bg-slate-950">
      {/* ================= SISI FORM ================= */}
      <main className="relative isolate flex flex-col overflow-hidden px-6 py-8 sm:px-10 lg:px-16 xl:px-24">
        {/* Dekorasi lembut (tidak interaktif) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-300/25 blur-3xl dark:bg-emerald-500/10" />
          <div className="absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-teal-200/30 blur-3xl dark:bg-teal-600/10" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(5,150,105,0.14)_1px,transparent_1.5px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_70%_45%_at_50%_0%,#000_10%,transparent_100%)] [-webkit-mask-image:radial-gradient(ellipse_70%_45%_at_50%_0%,#000_10%,transparent_100%)] dark:bg-[radial-gradient(rgba(110,231,183,0.1)_1px,transparent_1.5px)]" />
        </div>

        <Link
          to="/"
          className="group inline-flex w-fit items-center gap-2 rounded-lg py-1 text-sm font-medium text-slate-600 transition-colors duration-300 hover:text-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 dark:text-slate-300 dark:hover:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-0.5 motion-reduce:transition-none" />
          Kembali ke beranda
        </Link>

        <div className="mx-auto my-auto flex w-full max-w-sm flex-col space-y-7 py-10">
          {/* Header */}
          <div className="flex flex-col space-y-5 text-left">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-lg shadow-teal-700/25 dark:bg-emerald-400 dark:text-[#123b29] dark:shadow-emerald-500/20">
              <GraduationCap className="h-6 w-6" />
            </div>

            <div className="flex flex-col space-y-2">
              <h1
                className={`text-3xl font-black tracking-[-0.04em] sm:text-4xl ${headingText}`}
              >
                Selamat datang kembali
              </h1>
              <p className={`text-sm leading-7 ${mutedText}`}>
                Masuk untuk melanjutkan belajar.
              </p>
            </div>
          </div>

          {/* Info redirect */}
          {cameFromProtectedPage && !errorMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/80 p-3 text-sm text-teal-900 dark:border-teal-800/60 dark:bg-teal-950/40 dark:text-teal-100"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Masuk dulu untuk membuka halaman yang kamu tuju.</span>
            </div>
          )}

          {/* Error dari server */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex w-full flex-col space-y-5"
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
                  ref={emailRef}
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoFocus
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError("");
                    if (errorMessage) setErrorMessage("");
                  }}
                  onBlur={() => email && setEmailError(validateEmail(email))}
                  disabled={isLoading}
                  aria-invalid={!!emailError}
                  aria-describedby={emailError ? "email-error" : undefined}
                  className={`${inputBase} ${
                    emailError ? inputInvalid : inputNormal
                  } pl-10 pr-3.5`}
                />
              </div>

              {emailError && (
                <p
                  id="email-error"
                  className="text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {emailError}
                </p>
              )}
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
                  ref={passwordRef}
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError("");
                    if (errorMessage) setErrorMessage("");
                  }}
                  onKeyDown={detectCapsLock}
                  onKeyUp={detectCapsLock}
                  onBlur={() => setCapsLockOn(false)}
                  disabled={isLoading}
                  aria-invalid={!!passwordError}
                  aria-describedby={
                    [
                      passwordError ? "password-error" : "",
                      capsLockOn ? "password-caps" : "",
                    ]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  className={`${inputBase} ${
                    passwordError ? inputInvalid : inputNormal
                  } pl-10 pr-11`}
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
                  aria-pressed={showPassword}
                  disabled={isLoading}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {passwordError && (
                <p
                  id="password-error"
                  className="text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {passwordError}
                </p>
              )}

              {capsLockOn && (
                <p
                  id="password-caps"
                  className="text-xs font-medium text-amber-700 dark:text-amber-300"
                >
                  Caps Lock sedang aktif.
                </p>
              )}
            </div>

            {/* TOMBOL LOGIN */}
            <button
              type="submit"
              disabled={isLoading}
              aria-busy={isLoading}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-teal-700 text-sm font-bold text-white shadow-lg shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:shadow-emerald-500/10 dark:hover:bg-emerald-400 dark:focus-visible:ring-offset-slate-950"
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
        </div>
      </main>

      {/* ================= SISI VISUAL ================= */}
      <ShowcasePanel />
    </div>
  );
}

export default LoginPage;
