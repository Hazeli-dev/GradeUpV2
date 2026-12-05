
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = [
  "https://gradeup.web.id",
  "https://www.gradeup.web.id",
];

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

function jsonResponse(
  data: Record<string, unknown>,
  status: number,
  headers: Record<string, string>,
) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...headers,
      "Content-Type": "application/json",
    },
  });
}

async function hashRateLimitKey(ip: string, secret: string) {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`${secret}:${ip}`)
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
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

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";

  if (!allowedOrigins.includes(origin)) {
    return new Response("Origin tidak diizinkan.", { status: 403 });
  }

  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { error: "Metode tidak diizinkan." },
      405,
      headers,
    );
  }

  try {
    const apiKey = Deno.env.get("RESEND_API_KEY");
    const adminEmail = Deno.env.get("CONTACT_ADMIN_EMAIL");
    const fromEmail = Deno.env.get("CONTACT_FROM_EMAIL");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!apiKey || !adminEmail || !fromEmail || !supabaseUrl || !serviceRoleKey) {
      console.error("Konfigurasi Resend belum lengkap.");

      return jsonResponse(
        { error: "Layanan email belum dikonfigurasi." },
        500,
        headers,
      );
    }

    const body = await req.json();

    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const subject = String(body.subject ?? "").trim();
    const message = String(body.message ?? "").trim();
    const website = String(body.website ?? "").trim();

    // Honeypot sederhana untuk mengurangi spam bot.
    if (website) {
      return jsonResponse({ success: true }, 200, headers);
    }

    if (
      !name ||
      !email ||
      !subject ||
      !message ||
      name.length > 100 ||
      email.length > 254 ||
      subject.length > 150 ||
      message.length < 10 ||
      message.length > 5000
    ) {
      return jsonResponse(
        { error: "Data formulir tidak valid." },
        400,
        headers,
      );
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email)) {
      return jsonResponse(
        { error: "Alamat email tidak valid." },
        400,
        headers,
      );
    }

    // Rate-limit by a salted hash of the client IP; never store the raw IP.
    const clientIp =
      req.headers.get("cf-connecting-ip") ??
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    const ipHash = await hashRateLimitKey(clientIp, serviceRoleKey);

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: rateLimit, error: rateLimitError } = await supabaseAdmin.rpc(
      "consume_contact_email_rate_limit",
      { p_ip_hash: ipHash }
    );

    if (rateLimitError || !rateLimit) {
      console.error("Contact email rate-limit check failed:", rateLimitError);
      return jsonResponse(
        { error: "Layanan kontak sementara tidak tersedia." },
        503,
        headers,
      );
    }

    if (rateLimit.allowed !== true) {
      return jsonResponse(
        {
          error: "Terlalu banyak pesan. Coba lagi setelah beberapa saat.",
          retry_after_seconds: rateLimit.retry_after_seconds,
        },
        429,
        headers,
      );
    }

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeSubject = escapeHtml(subject);
    const safeMessage = escapeHtml(message).replace(/\n/g, "<br>");

    const resendResponse = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [adminEmail],
          reply_to: email,
          subject: `[GradeUp Contact] ${subject}`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#222">
              <h2>Pesan Baru dari Website GradeUp</h2>
              <p><strong>Nama:</strong> ${safeName}</p>
              <p><strong>Email:</strong> ${safeEmail}</p>
              <p><strong>Subjek:</strong> ${safeSubject}</p>
              <hr />
              <h3>Isi Pesan</h3>
              <p style="line-height:1.7">${safeMessage}</p>
              <hr />
              <p style="font-size:12px;color:#777">
                Pesan ini dikirim melalui formulir kontak GradeUp.
              </p>
            </div>
          `,
          text: [
            "Pesan Baru dari Website GradeUp",
            `Nama: ${name}`,
            `Email: ${email}`,
            `Subjek: ${subject}`,
            "",
            message,
          ].join("\n"),
        }),
      },
    );

    const resendData = await resendResponse.json();

    if (!resendResponse.ok) {
      console.error("Resend error:", resendData);

      return jsonResponse(
        { error: "Pesan belum berhasil dikirim. Silakan coba lagi." },
        502,
        headers,
      );
    }

    return jsonResponse(
      {
        success: true,
        message: "Pesan berhasil dikirim.",
      },
      200,
      headers,
    );
  } catch (error) {
    console.error("Contact function error:", error);

    return jsonResponse(
      { error: "Terjadi kesalahan saat mengirim pesan." },
      500,
      headers,
    );
  }
});
