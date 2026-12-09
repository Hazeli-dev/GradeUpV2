import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// =====================================================
// EMAIL PENGINGAT BELAJAR HEMAT KUOTA GRADEUP
// - Dipanggil pg_cron harian 09.00 WIB lewat pg_net dengan
//   header x-gradeup-cron-secret (Vault) yang harus sama
//   dengan Edge Function secret LEARNING_REMINDER_CRON_SECRET.
// - RPC claim_due_learning_reminders yang menegakkan semua
//   batas hemat kuota Resend Free (100/hari, 3.000/bulan):
//   maks 1 email/siswa/minggu, hanya Jumat-Minggu, maks 50
//   percobaan/hari, hanya target belum tercapai atau streak
//   >= 3 terancam, toggle mati/baru daftar tidak dikirimi.
// - Kegagalan tercatat di learning_reminder_log, coba lagi
//   maks 3 percobaan jeda >20 jam dalam minggu yang sama.
// - Body opsional { only_user_id } membatasi ke satu akun
//   (uji aman pimpinan); tetap butuh secret yang sama.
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
  week_start: string;
  trigger_reason: "target" | "streak";
  weekly_target: number | null;
  progress_this_week: number;
  days_left: number;
  streak_days: number;
  weakest_topic: string | null;
  unsubscribe_token: string;
}

function reminderText(reminder: DueReminder): {
  subject: string;
  opening: string;
  detail: string;
} {
  const daysLeft = reminder.days_left;
  const sisaHari =
    daysLeft <= 0
      ? "hari ini hari terakhir minggu ini"
      : daysLeft === 1
        ? "masih ada hari ini dan besok"
        : `masih ada ${daysLeft + 1} hari termasuk hari ini`;

  if (reminder.trigger_reason === "target" && reminder.weekly_target) {
    const sisa = Math.max(
      0,
      reminder.weekly_target - reminder.progress_this_week,
    );
    return {
      subject: `Target mingguanmu tinggal ${sisa} aktivitas lagi`,
      opening:
        `Minggu ini kamu sudah menyelesaikan ` +
        `${reminder.progress_this_week} dari ${reminder.weekly_target} ` +
        `aktivitas target mingguanmu. Tinggal ${sisa} lagi, dan ` +
        `${sisaHari} sampai Minggu.`,
      detail:
        reminder.streak_days >= 2
          ? `Streak belajarmu juga sedang berjalan ${reminder.streak_days} hari — sayang kalau putus.`
          : "Satu pelajaran atau satu paket ujian saja sudah mengurangi sisanya.",
    };
  }

  return {
    subject: `Streak ${reminder.streak_days} harimu jangan sampai putus`,
    opening:
      `Kamu sudah belajar ${reminder.streak_days} hari berturut-turut. ` +
      `Hari ini kamu belum belajar, jadi streak itu bisa putus ` +
      `kalau hari ini dilewatkan.`,
    detail:
      "Satu pelajaran singkat atau satu paket ujian hari ini sudah cukup untuk menjaganya.",
  };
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

  const expectedSecret =
    Deno.env.get("LEARNING_REMINDER_CRON_SECRET") ?? "";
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
    "claim_due_learning_reminders",
    { p_limit: 50, p_only_user_id: onlyUserId },
  );

  if (claimError) {
    console.error("Gagal mengklaim pengingat belajar:", claimError.message);
    return jsonResponse(
      { success: false, error: "Gagal mengambil daftar pengingat." },
      500,
    );
  }

  const reminders = (due ?? []) as DueReminder[];
  let sent = 0;
  let failed = 0;

  for (const reminder of reminders) {
    const { subject, opening, detail } = reminderText(reminder);
    const dashboardUrl = `${frontendUrl}/dashboard`;
    const resultsUrl = `${frontendUrl}/dashboard/results`;
    const unsubscribeUrl =
      `${frontendUrl}/berhenti-pengingat/${reminder.unsubscribe_token}`;
    const weakestLine = reminder.weakest_topic
      ? `Topik yang bisa kamu latih lagi: ${reminder.weakest_topic}. Lihat peta penguasaanmu di Hasil Belajar.`
      : null;

    const text = [
      `Halo ${reminder.name},`,
      "",
      opening,
      detail,
      ...(weakestLine ? ["", weakestLine, resultsUrl] : []),
      "",
      `Lanjut belajar di sini: ${dashboardUrl}`,
      "",
      "Pengingat ini paling banyak dikirim sekali seminggu, hanya bila target mingguanmu belum tercapai atau streak belajarmu terancam putus.",
      `Tidak mau menerima pengingat belajar lagi? Berhenti di sini: ${unsubscribeUrl}`,
      "Kamu juga bisa mematikannya di Pengaturan > Preferensi Belajar.",
      "",
      "Butuh bantuan? Balas email ini atau hubungi zaqicemerlang@gmail.com / +62 812-3377-3620.",
      "",
      "Salam,",
      "Tim GradeUp",
    ].join("\n");

    const html = `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;max-width:560px;margin:0 auto;padding:24px">
        <h2 style="color:#065f46;margin:0 0 12px">Sedikit lagi, kamu bisa!</h2>
        <p>Halo ${escapeHtml(reminder.name)},</p>
        <p>${escapeHtml(opening)}</p>
        <p>${escapeHtml(detail)}</p>
        ${
          weakestLine
            ? `<p>${escapeHtml(weakestLine)}<br><a href="${resultsUrl}">Lihat Hasil Belajar</a></p>`
            : ""
        }
        <p style="margin:20px 0">
          <a href="${dashboardUrl}" style="background:#047857;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:12px;display:inline-block">Lanjut Belajar</a>
        </p>
        <p style="color:#475569;font-size:14px">
          Pengingat ini paling banyak dikirim sekali seminggu, hanya bila
          target mingguanmu belum tercapai atau streak belajarmu terancam putus.<br>
          <a href="${unsubscribeUrl}">Berhenti menerima pengingat belajar</a>
          — atau matikan di Pengaturan &gt; Preferensi Belajar.<br>
          Butuh bantuan? Balas email ini atau hubungi
          zaqicemerlang@gmail.com / +62 812-3377-3620.
        </p>
        <p>Salam,<br>Tim GradeUp</p>
      </div>`;

    let errorMessage: string | null = null;
    const pushed = await tryPush(reminder.user_id, subject, opening, "/dashboard/results");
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
        const detailText = await response.text().catch(() => "");
        errorMessage =
          `Resend HTTP ${response.status}: ${detailText.slice(0, 300)}`;
      }
      }
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : String(error);
    }

    const ok = errorMessage === null;
    if (ok) sent += 1;
    else failed += 1;

    const { error: finishError } = await supabase.rpc(
      "finish_learning_reminder",
      {
        p_user_id: reminder.user_id,
        p_week_start: reminder.week_start,
        p_sent: ok,
        p_error: errorMessage,
      },
    );
    if (finishError) {
      console.error(
        "Gagal mencatat hasil pengingat belajar:",
        finishError.message,
      );
    }
  }

  return jsonResponse(
    { success: true, claimed: reminders.length, sent, failed },
    200,
  );
});
