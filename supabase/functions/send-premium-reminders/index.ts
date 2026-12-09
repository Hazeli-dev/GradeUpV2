import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// =====================================================
// EMAIL PENGINGAT PREMIUM AKAN BERAKHIR GRADEUP
// - Dipanggil pg_cron harian 09.00 WIB lewat pg_net dengan
//   header x-gradeup-cron-secret (Vault) yang harus sama
//   dengan Edge Function secret PREMIUM_REMINDER_CRON_SECRET.
// - Tahap H-7, H-3, H-1, dan hari berakhir; masing-masing
//   maksimal sekali per masa Premium (RPC claim idempoten).
// - Kegagalan email tercatat di premium_reminder_log dan
//   hanya dicoba ulang terbatas (maks 3, jeda >20 jam).
// - Body opsional { only_user_id } membatasi ke satu akun
//   (untuk uji aman pimpinan); tetap butuh secret yang sama.
// =====================================================

function jsonResponse(data: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[char];
  });
}

function formatDate(value: unknown): string {
  if (!value) return "-";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Perbandingan secret tanpa bocor lewat waktu sedapat mungkin. */
function secretMatches(given: string, expected: string): boolean {
  if (!given || !expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i += 1) {
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

interface DueReminder {
  user_id: string;
  email: string;
  name: string;
  premium_until: string;
  stage: "h7" | "h3" | "h1" | "expired";
  is_promo_free: boolean;
}

function stageText(reminder: DueReminder): { subject: string; opening: string } {
  const until = formatDate(reminder.premium_until);
  const masa = reminder.is_promo_free
    ? "Premium gratis 1 bulan dari promo 100 pendaftar pertama kamu"
    : "Premium kamu";
  switch (reminder.stage) {
    case "h7":
      return {
        subject: `Premium GradeUp kamu berakhir 7 hari lagi (${until})`,
        opening: `${masa} akan berakhir pada ${until}, sekitar 7 hari lagi.`,
      };
    case "h3":
      return {
        subject: `Premium GradeUp kamu berakhir 3 hari lagi (${until})`,
        opening: `${masa} akan berakhir pada ${until}, sekitar 3 hari lagi.`,
      };
    case "h1":
      return {
        subject: `Premium GradeUp kamu berakhir besok (${until})`,
        opening: `${masa} akan berakhir besok, ${until}.`,
      };
    default:
      return {
        subject: `Premium GradeUp kamu berakhir hari ini (${until})`,
        opening: `${masa} berakhir hari ini, ${until}.`,
      };
  }
}


// Push menggantikan email bila siswa mengaktifkannya (hemat kuota
// Resend, tidak dobel). Gagal/tidak ada langganan -> email seperti biasa.
async function tryPush(userId: string, title: string, body: string, url: string): Promise<boolean> {
  const secret = Deno.env.get("PUSH_INTERNAL_SECRET") ?? "";
  const base = Deno.env.get("SUPABASE_URL") ?? "";
  if (!secret || !base) return false;
  try {
    const res = await fetch(`${base}/functions/v1/send-push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-gradeup-push-secret": secret },
      body: JSON.stringify({ user_id: userId, title, body, url }),
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    return Number(data.delivered ?? 0) >= 1;
  } catch { return false; }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Metode tidak diizinkan." }, 405);
  }

  const expectedSecret = Deno.env.get("PREMIUM_REMINDER_CRON_SECRET") ?? "";
  const givenSecret = req.headers.get("x-gradeup-cron-secret") ?? "";
  if (!secretMatches(givenSecret, expectedSecret)) {
    return jsonResponse({ success: false, error: "Tidak diizinkan." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const resendApiKey = Deno.env.get("RESEND_API_KEY") ?? "";
  const fromEmail =
    Deno.env.get("RECEIPT_FROM_EMAIL") ??
    Deno.env.get("CONTACT_FROM_EMAIL") ??
    "";
  const replyTo =
    Deno.env.get("CONTACT_ADMIN_EMAIL") ?? "zaqicemerlang@gmail.com";
  const frontendUrl = (
    Deno.env.get("FRONTEND_URL") ?? "https://www.gradeup.web.id"
  ).replace(/\/$/, "");

  if (!supabaseUrl || !serviceRoleKey || !resendApiKey || !fromEmail) {
    return jsonResponse(
      { success: false, error: "Konfigurasi server belum lengkap." },
      500,
    );
  }

  const body = await req.json().catch(() => ({}));
  const onlyUserId =
    typeof body.only_user_id === "string" && body.only_user_id.length <= 64
      ? body.only_user_id
      : null;

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: due, error: claimError } = await supabase.rpc(
    "claim_due_premium_reminders",
    { p_limit: 50, p_only_user_id: onlyUserId },
  );

  if (claimError) {
    console.error("Gagal mengklaim pengingat Premium:", claimError.message);
    return jsonResponse(
      { success: false, error: "Gagal mengambil daftar pengingat." },
      500,
    );
  }

  const reminders = (due ?? []) as DueReminder[];
  let sent = 0;
  let failed = 0;

  for (const reminder of reminders) {
    const { subject, opening } = stageText(reminder);
    const until = formatDate(reminder.premium_until);
    const pricingUrl = `${frontendUrl}/pricing`;
    const dashboardUrl = `${frontendUrl}/dashboard`;

    const text = [
      `Halo ${reminder.name},`,
      "",
      opening,
      "",
      "Kalau kamu perpanjang, masa Premium barunya ditambahkan dari masa yang sekarang, jadi tidak ada hari yang hilang. Semua materi, latihan, dan ujian Premium tetap terbuka tanpa terputus.",
      "",
      `Perpanjang di sini: ${pricingUrl}`,
      `Dashboard kamu: ${dashboardUrl}`,
      "",
      "Tidak perlu terburu-buru — pengingat ini hanya supaya kamu tidak kaget saat masa Premium habis.",
      "",
      "Butuh bantuan? Balas email ini atau hubungi zaqicemerlang@gmail.com / +62 812-3377-3620.",
      "",
      "Salam,",
      "Tim GradeUp",
      `Premium aktif sampai: ${until}`,
    ].join("\n");

    const html = `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;max-width:560px;margin:0 auto;padding:24px">
        <h2 style="color:#065f46;margin:0 0 12px">Premium GradeUp kamu akan berakhir</h2>
        <p>Halo ${escapeHtml(reminder.name)},</p>
        <p>${escapeHtml(opening)}</p>
        <p>Kalau kamu perpanjang, masa Premium barunya <strong>ditambahkan</strong> dari masa yang sekarang, jadi tidak ada hari yang hilang. Semua materi, latihan, dan ujian Premium tetap terbuka tanpa terputus.</p>
        <p style="margin:20px 0">
          <a href="${pricingUrl}" style="background:#047857;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:12px;display:inline-block">Perpanjang Premium</a>
        </p>
        <p>Tidak perlu terburu-buru — pengingat ini hanya supaya kamu tidak kaget saat masa Premium habis.</p>
        <p style="color:#475569;font-size:14px">Premium aktif sampai: <strong>${escapeHtml(until)}</strong><br>
        Dashboard: <a href="${dashboardUrl}">${dashboardUrl}</a><br>
        Butuh bantuan? Balas email ini atau hubungi zaqicemerlang@gmail.com / +62 812-3377-3620.</p>
        <p>Salam,<br>Tim GradeUp</p>
      </div>`;

    let errorMessage: string | null = null;
    const pushed = await tryPush(reminder.user_id, subject, opening, "/pricing");
    try {
      if (!pushed) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [reminder.email],
          reply_to: replyTo,
          subject,
          html,
          text,
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        errorMessage = `Resend HTTP ${response.status}: ${detail.slice(0, 300)}`;
      }
      }
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : String(error);
    }

    const ok = errorMessage === null;
    if (ok) sent += 1;
    else failed += 1;

    const { error: finishError } = await supabase.rpc(
      "finish_premium_reminder",
      {
        p_user_id: reminder.user_id,
        p_premium_until: reminder.premium_until,
        p_stage: reminder.stage,
        p_sent: ok,
        p_error: errorMessage,
      },
    );
    if (finishError) {
      console.error(
        "Gagal mencatat hasil pengingat Premium:",
        finishError.message,
      );
    }
  }

  return jsonResponse(
    { success: true, claimed: reminders.length, sent, failed },
    200,
  );
});
