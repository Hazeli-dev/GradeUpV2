import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// =====================================================
// EMAIL BUKTI BAYAR GRADEUP
// - Dipanggil internal (service_role) oleh duitku-callback dan
//   admin-check-payment sesudah pembayaran lunas, atau oleh
//   siswa pemilik transaksi untuk "Kirim ulang bukti".
// - Idempotensi + anti-spam dijaga RPC claim_payment_receipt:
//   otomatis hanya sekali berhasil, kirim ulang maks 5 kali
//   total dengan jeda 10 menit.
// - Kegagalan email tidak pernah menggagalkan aktivasi
//   Premium: pemanggil internal memperlakukannya best-effort.
// =====================================================

const allowedOrigins = [
  "https://gradeup.web.id",
  "https://www.gradeup.web.id",
];

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  Vary: "Origin",
});

function jsonResponse(
  data: Record<string, unknown>,
  status: number,
  headers: Record<string, string>,
) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>\"']/g, (char) => {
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

function formatRupiah(value: unknown): string {
  const amount = Number(value ?? 0);
  return `Rp${amount.toLocaleString("id-ID")}`;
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

const REASON_MESSAGES: Record<string, string> = {
  not_found: "Transaksi tidak ditemukan.",
  not_paid: "Transaksi ini belum lunas, bukti bayar belum tersedia.",
  already_sent: "Bukti bayar sudah pernah terkirim ke email kamu.",
  in_progress: "Bukti bayar sedang dikirim. Tunggu sebentar ya.",
  limit_reached:
    "Batas kirim ulang bukti bayar sudah tercapai. Hubungi bantuan GradeUp bila masih memerlukan.",
  too_soon: "Baru saja dikirim. Coba lagi setelah 10 menit.",
  no_email: "Alamat email akun tidak ditemukan.",
};

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const headers = corsHeaders(
    allowedOrigins.includes(origin) ? origin : allowedOrigins[1],
  );

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers });
  }
  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Metode tidak diizinkan." }, 405, headers);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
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

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { success: false, error: "Konfigurasi server belum lengkap." },
      500,
      headers,
    );
  }

  let invoiceNumber = "";
  try {
    const body = await req.json().catch(() => ({}));
    invoiceNumber = String(body.invoice_number ?? "").trim();
    const force = body.resend === true;
    if (!invoiceNumber || invoiceNumber.length > 100) {
      return jsonResponse(
        { success: false, error: "Nomor invoice tidak valid." },
        400,
        headers,
      );
    }

    const authHeader = req.headers.get("authorization") ?? "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
    const isInternal = bearer !== "" && bearer === serviceRoleKey;

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (!isInternal) {
      // Jalur siswa: wajib login dan hanya transaksi milik sendiri.
      if (!bearer || !anonKey) {
        return jsonResponse(
          { success: false, error: "Sesi login tidak valid." },
          401,
          headers,
        );
      }
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${bearer}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: authData, error: authError } =
        await userClient.auth.getUser();
      if (authError || !authData.user) {
        return jsonResponse(
          { success: false, error: "Sesi login tidak valid." },
          401,
          headers,
        );
      }
      const { data: tx, error: txError } = await adminClient
        .from("transactions")
        .select("user_id")
        .eq("invoice_number", invoiceNumber)
        .maybeSingle();
      if (txError || !tx || tx.user_id !== authData.user.id) {
        return jsonResponse(
          { success: false, error: "Transaksi tidak ditemukan." },
          404,
          headers,
        );
      }
    }

    const { data: claim, error: claimError } = await adminClient.rpc(
      "claim_payment_receipt",
      { p_invoice_number: invoiceNumber, p_force: force },
    );
    if (claimError) {
      console.error("Klaim bukti bayar gagal:", claimError.message);
      return jsonResponse(
        { success: false, error: "Bukti bayar belum bisa dikirim. Coba lagi nanti." },
        500,
        headers,
      );
    }
    if (!claim?.claimed) {
      const reason = String(claim?.reason ?? "unknown");
      return jsonResponse(
        {
          success: false,
          reason,
          error: REASON_MESSAGES[reason] ?? "Bukti bayar belum bisa dikirim.",
        },
        reason === "not_found" ? 404 : 409,
        headers,
      );
    }

    async function finish(sent: boolean) {
      const { error } = await adminClient.rpc("finish_payment_receipt", {
        p_invoice_number: invoiceNumber,
        p_sent: sent,
      });
      if (error) console.error("finish_payment_receipt gagal:", error.message);
    }

    if (!resendApiKey || !fromEmail) {
      console.error("Konfigurasi Resend belum lengkap untuk bukti bayar.");
      await finish(false);
      return jsonResponse(
        { success: false, error: "Layanan email belum dikonfigurasi." },
        500,
        headers,
      );
    }

    const studentName = String(claim.student_name ?? "Siswa GradeUp");
    const planName = String(claim.plan_name ?? "Premium");
    const paidDate = formatDate(claim.paid_at);
    const premiumUntil = formatDate(claim.premium_until);
    const amountLabel = formatRupiah(claim.amount);
    const historyUrl = `${frontendUrl}/dashboard/settings`;

    const rows: Array<[string, string]> = [
      ["Nomor invoice", invoiceNumber],
      ["Paket", planName],
      ["Jumlah dibayar", amountLabel],
      ["Metode pembayaran", String(claim.payment_method ?? "-")],
      ["Tanggal bayar", paidDate],
      ["Premium aktif sampai", premiumUntil],
    ];
    const rowsHtml = rows
      .map(
        ([label, value]) =>
          `<tr><td style="padding:8px 12px;color:#64748b">${escapeHtml(label)}</td><td style="padding:8px 12px;font-weight:700;color:#0f172a">${escapeHtml(value)}</td></tr>`,
      )
      .join("");

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [String(claim.student_email)],
        reply_to: replyTo,
        subject: `Bukti Pembayaran GradeUp — ${planName} (${invoiceNumber})`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#1e293b">
            <h2 style="color:#065f46">Terima kasih, ${escapeHtml(studentName)}!</h2>
            <p style="line-height:1.7">Pembayaran Premium kamu di <strong>GradeUp</strong> sudah kami terima dan Premium kamu sudah aktif. Berikut bukti pembayarannya:</p>
            <table style="width:100%;border-collapse:collapse;background:#ecfdf5;border-radius:12px">${rowsHtml}</table>
            <p style="line-height:1.7;margin-top:20px">Riwayat pembayaran dan invoice bisa kamu lihat kapan saja di <a href="${historyUrl}" style="color:#047857;font-weight:700">Pengaturan &gt; Pembayaran</a>.</p>
            <p style="line-height:1.7">Selamat belajar, semoga naik kelas lebih cepat!</p>
            <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0" />
            <p style="font-size:12px;color:#64748b;line-height:1.6">
              GradeUp — Tanjunganom, Nganjuk<br />
              Bantuan: zaqicemerlang@gmail.com / +62 812-3377-3620
            </p>
          </div>
        `,
        text: [
          `Terima kasih, ${studentName}!`,
          "",
          "Pembayaran Premium kamu di GradeUp sudah kami terima dan Premium kamu sudah aktif.",
          ...rows.map(([label, value]) => `${label}: ${value}`),
          "",
          `Riwayat pembayaran: ${historyUrl} (Pengaturan > Pembayaran)`,
          "",
          "GradeUp — Tanjunganom, Nganjuk",
          "Bantuan: zaqicemerlang@gmail.com / +62 812-3377-3620",
        ].join("\n"),
      }),
    });

    if (!resendResponse.ok) {
      const detail = await resendResponse.text().catch(() => "");
      console.error("Resend bukti bayar gagal:", resendResponse.status, detail.slice(0, 300));
      await finish(false);
      return jsonResponse(
        { success: false, error: "Email bukti bayar belum berhasil dikirim. Coba lagi nanti." },
        502,
        headers,
      );
    }

    await finish(true);
    return jsonResponse(
      { success: true, message: "Bukti bayar terkirim ke email kamu." },
      200,
      headers,
    );
  } catch (error) {
    console.error(
      "send-payment-receipt error:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return jsonResponse(
      { success: false, error: "Terjadi kesalahan saat mengirim bukti bayar." },
      500,
      headers,
    );
  }
});
