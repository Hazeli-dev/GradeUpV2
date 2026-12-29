
import { supabase } from "@/lib/supabase";
import { pesanErrorSiswa } from "@/lib/pesan-error";

// ======================================================
// KONFIGURASI SUPABASE
// ======================================================

const isConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

// ======================================================
// TIPE AUTHENTICATION
// ======================================================

export interface AuthResult {
  ok: boolean;
  message: string;
  data?: any;
}

// ======================================================
// URL REDIRECT AUTHENTICATION
// ======================================================

function getAuthRedirectUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

// Pesan mentah Supabase berbahasa Inggris (mis. "User already
// registered", "Email not confirmed") membingungkan siswa baru;
// petakan yang umum ke Bahasa Indonesia + langkah berikutnya.
export function friendlyAuthMessage(message: string): string {
  const normalized = message.toLowerCase();
  if (
    normalized.includes("already registered") ||
    normalized.includes("already been registered") ||
    normalized.includes("user already exists")
  ) {
    return "Email ini sudah terdaftar. Silakan masuk, atau gunakan menu lupa kata sandi bila lupa.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Email belum diverifikasi. Periksa kotak masuk atau folder spam, lalu klik tautan verifikasi dari GradeUp.";
  }
  if (normalized.includes("invalid login credentials")) {
    return "Email atau kata sandi tidak cocok. Periksa kembali, atau gunakan menu lupa kata sandi.";
  }
  if (
    normalized.includes("rate limit") ||
    normalized.includes("too many requests") ||
    normalized.includes("for security purposes")
  ) {
    return "Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.";
  }
  if (normalized.includes("password should be at least")) {
    return "Kata sandi terlalu pendek. Gunakan minimal 8 karakter dengan huruf dan angka.";
  }
  if (
    normalized.includes("unable to validate email") ||
    normalized.includes("invalid email")
  ) {
    return "Alamat email tidak valid. Periksa kembali penulisannya.";
  }
  if (
    normalized.includes("failed to fetch") ||
    normalized.includes("network")
  ) {
    return "Koneksi bermasalah. Periksa internetmu, lalu coba lagi.";
  }
  // Pesan lain yang belum dikenal: jangan tampilkan mentah.
  return pesanErrorSiswa(
    message,
    "Terjadi kendala saat memproses akunmu. Coba lagi sebentar lagi, ya."
  );
}

// ======================================================
// VALIDASI KONFIGURASI
// ======================================================

function checkConfiguration(): AuthResult | null {
  if (!isConfigured) {
    return {
      ok: false,
      message:
        "Layanan masuk sedang bermasalah. Coba lagi sebentar lagi, atau hubungi admin GradeUp.",
    };
  }

  return null;
}

// ======================================================
// 1. MASUK DENGAN EMAIL DAN PASSWORD
// ======================================================

export async function signIn(
  email: string,
  password: string
): Promise<AuthResult> {
  const configurationError = checkConfiguration();

  if (configurationError) return configurationError;

  try {
    const normalizedEmail = email.trim().toLowerCase();

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

    if (error) {
      return {
        ok: false,
        message: friendlyAuthMessage(error.message),
      };
    }

    return {
      ok: true,
      message: "Berhasil masuk!",
      data,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      message:
        pesanErrorSiswa(err, "Terjadi kesalahan saat masuk."),
    };
  }
}

// ======================================================
// 2. DAFTAR DENGAN EMAIL, PASSWORD, DAN REFERRAL
// ======================================================

export async function signUp(
  name: string,
  email: string,
  password: string,
  referralCode?: string,
  education?: { level: string; grade: number }
): Promise<AuthResult> {
  const configurationError = checkConfiguration();

  if (configurationError) return configurationError;

  try {
    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    const normalizedReferralCode = referralCode
      ?.trim()
      .toUpperCase();

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,

      options: {
        // Redirect setelah pengguna mengklik email verifikasi
        emailRedirectTo: getAuthRedirectUrl("/verify-email"),

        // Metadata profil dan referral
        data: {
          full_name: normalizedName,

          ...(normalizedReferralCode
            ? {
                referral_code: normalizedReferralCode,
              }
            : {}),
          ...(education
            ? {
                education_level: education.level,
                grade: education.grade,
              }
            : {}),
        },
      },
    });

    if (error) {
      return {
        ok: false,
        message: friendlyAuthMessage(error.message),
      };
    }

    return {
      ok: true,
      message: data.session
        ? "Pendaftaran berhasil! Selamat datang di GradeUp."
        : "Pendaftaran berhasil! Silakan periksa email untuk verifikasi akun.",
      data,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      message:
        pesanErrorSiswa(err, "Terjadi kesalahan saat mendaftar."),
    };
  }
}

// ======================================================
// 3. PERMINTAAN RESET KATA SANDI
// ======================================================

export async function requestPasswordReset(
  email: string
): Promise<AuthResult> {
  const configurationError = checkConfiguration();

  if (configurationError) return configurationError;

  try {
    const normalizedEmail = email.trim().toLowerCase();

    const { error } =
      await supabase.auth.resetPasswordForEmail(
        normalizedEmail,
        {
          redirectTo: getAuthRedirectUrl("/reset-password"),
        }
      );

    if (error) {
      return {
        ok: false,
        message: friendlyAuthMessage(error.message),
      };
    }

    return {
      ok: true,
      message:
        "Tautan pengaturan ulang kata sandi telah dikirim ke email Anda.",
    };
  } catch (err: unknown) {
    return {
      ok: false,
      message:
        pesanErrorSiswa(err, "Gagal mengirim permintaan reset kata sandi."),
    };
  }
}

// ======================================================
// 4. PERBARUI KATA SANDI
// ======================================================

export async function resetPassword(
  password: string
): Promise<AuthResult> {
  const configurationError = checkConfiguration();

  if (configurationError) return configurationError;

  try {
    const { error } = await supabase.auth.updateUser({
      password,
    });

    if (error) {
      return {
        ok: false,
        message: friendlyAuthMessage(error.message),
      };
    }

    return {
      ok: true,
      message: "Kata sandi berhasil diperbarui.",
    };
  } catch (err: unknown) {
    return {
      ok: false,
      message:
        pesanErrorSiswa(err, "Gagal memperbarui kata sandi."),
    };
  }
}

// ======================================================
// 5. KIRIM ULANG EMAIL VERIFIKASI
// ======================================================

export async function resendVerification(
  email?: string
): Promise<AuthResult> {
  const configurationError = checkConfiguration();

  if (configurationError) return configurationError;

  try {
    let targetEmail = email?.trim().toLowerCase();

    // Ambil email dari session jika tidak diberikan
    if (!targetEmail) {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) {
        return {
          ok: false,
          message: pesanErrorSiswa(sessionError, "Sesi masukmu sudah berakhir. Silakan masuk lagi."),
        };
      }

      targetEmail = session?.user?.email?.toLowerCase();
    }

    if (!targetEmail) {
      return {
        ok: false,
        message:
          "Email tidak ditemukan. Silakan masukkan alamat email Anda.",
      };
    }

    const { error } = await supabase.auth.resend({
      type: "signup",
      email: targetEmail,

      options: {
        emailRedirectTo: getAuthRedirectUrl("/verify-email"),
      },
    });

    if (error) {
      return {
        ok: false,
        message: friendlyAuthMessage(error.message),
      };
    }

    return {
      ok: true,
      message:
        "Email verifikasi berhasil dikirim ulang. Silakan periksa kotak masuk Anda.",
    };
  } catch (err: unknown) {
    return {
      ok: false,
      message:
        pesanErrorSiswa(err, "Gagal mengirim ulang email verifikasi."),
    };
  }
}

// ======================================================
// DEFAULT EXPORT
// ======================================================

const authService = {
  signIn,
  signUp,
  requestPasswordReset,
  resetPassword,
  resendVerification,
};

export default authService;
