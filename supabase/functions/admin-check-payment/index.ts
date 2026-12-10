// Rekonsiliasi pembayaran Duitku oleh admin.
//
// Admin menekan "Periksa ke Duitku" pada transaksi pending di
// halaman Transaksi. Fungsi ini:
//   1. memverifikasi pemanggil login dan berperan admin,
//   2. menginquiry status transaksi ke Duitku
//      (POST /webapi/api/merchant/transactionStatus,
//       signature MD5(merchantCode + merchantOrderId + apiKey)),
//   3. bila Duitku menyatakan lunas (statusCode "00"),
//      menerapkan lewat RPC admin_reconcile_duitku_payment
//      yang bermuara ke process_duitku_callback (idempoten),
//   4. bila belum lunas, melaporkan status Duitku apa adanya;
//      status lokal hanya diubah menjadi kedaluwarsa bila
//      Duitku menyatakan gagal/kedaluwarsa dan lokal masih
//      pending belum terbayar,
//   5. mencatat setiap pemeriksaan ke admin_audit_log.
//
// Kredensial Duitku memakai secret yang sama dengan
// create-payment: DUITKU_MERCHANT_CODE, DUITKU_API_KEY,
// DUITKU_ENV. Nilainya tidak pernah dikembalikan ke klien.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { notifyTransactionSuccessBestEffort } from "../_shared/transaction-push.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

// MD5 murni (crypto.subtle tidak menyediakan MD5; signature
// inquiry Duitku memang MD5 menurut dokumentasi Duitku).
function md5(input: string): string {
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = Array.from({ length: 64 }, (_, i) =>
    Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296),
  );
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(
    Math.ceil((bytes.length + 9) / 64) * 64,
  );
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, bitLen >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bitLen / 4294967296), true);

  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const leftRotate = (x: number, c: number) =>
    ((x << c) | (x >>> (32 - c))) >>> 0;

  for (let chunk = 0; chunk < padded.length; chunk += 64) {
    const M = Array.from({ length: 16 }, (_, i) =>
      view.getUint32(chunk + i * 4, true),
    );
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      B = (B + leftRotate(F, S[i])) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }

  return [a0, b0, c0, d0]
    .map((word) =>
      [0, 8, 16, 24]
        .map((shift) => ((word >>> shift) & 0xff).toString(16).padStart(2, "0"))
        .join(""),
    )
    .join("");
}


// Kirim email bukti bayar secara best-effort sesudah rekonsiliasi
// menyatakan lunas; kegagalan email tidak mengubah hasil rekonsiliasi.
async function sendReceiptBestEffort(
  supabaseUrl: string,
  serviceRoleKey: string,
  invoiceNumber: string,
) {
  try {
    const res = await fetch(
      `${supabaseUrl}/functions/v1/send-payment-receipt`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ invoice_number: invoiceNumber }),
      },
    );
    if (!res.ok) {
      console.error("Email bukti bayar belum terkirim:", res.status);
    }
  } catch (err) {
    console.error("Email bukti bayar gagal dipanggil:", err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Method tidak diizinkan." }, 405);
  }

  try {
    const authorization = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const merchantCode = Deno.env.get("DUITKU_MERCHANT_CODE") ?? "";
    const apiKey = Deno.env.get("DUITKU_API_KEY") ?? "";
    const duitkuEnv = (Deno.env.get("DUITKU_ENV") ?? "sandbox").toLowerCase();

    if (!authorization || !supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse(
        { success: false, error: "Konfigurasi autentikasi tidak tersedia." },
        500,
      );
    }
    if (!merchantCode || !apiKey || !["sandbox", "production"].includes(duitkuEnv)) {
      return jsonResponse(
        { success: false, error: "Konfigurasi Duitku belum lengkap." },
        500,
      );
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) {
      return jsonResponse({ success: false, error: "Sesi login tidak valid." }, 401);
    }

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("role, email")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (profileError || profile?.role !== "admin") {
      return jsonResponse(
        { success: false, error: "Hanya admin yang boleh memeriksa pembayaran ke Duitku." },
        403,
      );
    }

    const body = await req.json().catch(() => null);
    const merchantOrderId = body?.merchant_order_id;
    if (
      typeof merchantOrderId !== "string" ||
      !/^[A-Za-z0-9-]{6,64}$/.test(merchantOrderId)
    ) {
      return jsonResponse(
        { success: false, error: "Nomor transaksi tidak valid." },
        400,
      );
    }

    const { data: transaction, error: transactionError } = await adminClient
      .from("transactions")
      .select("invoice_number, status, amount, payment_method, provider_transaction_id, paid_at, user_id")
      .eq("invoice_number", merchantOrderId)
      .eq("payment_provider", "duitku")
      .maybeSingle();
    if (transactionError) {
      console.error("Rekonsiliasi: lookup transaksi gagal:", transactionError.message);
      return jsonResponse({ success: false, error: "Gagal membaca transaksi." }, 500);
    }
    if (!transaction) {
      return jsonResponse({ success: false, error: "Transaksi Duitku tidak ditemukan." }, 404);
    }

    const audit = async (detail: Record<string, unknown>) => {
      const { error } = await adminClient.from("admin_audit_log").insert({
        actor_id: authData.user.id,
        actor_email: profile.email ?? authData.user.email ?? null,
        action: "periksa_pembayaran_duitku",
        target: merchantOrderId,
        detail,
      });
      if (error) console.error("Rekonsiliasi: audit gagal:", error.message);
    };

    // Inquiry status ke Duitku.
    const endpoint = duitkuEnv === "production"
      ? "https://passport.duitku.com/webapi/api/merchant/transactionStatus"
      : "https://sandbox.duitku.com/webapi/api/merchant/transactionStatus";
    const signature = md5(`${merchantCode}${merchantOrderId}${apiKey}`);

    let duitku: Record<string, unknown>;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantCode, merchantOrderId, signature }),
      });
      duitku = await response.json().catch(() => ({}));
      if (!response.ok) {
        await audit({ hasil: "duitku_http_error", http_status: response.status });
        return jsonResponse({
          success: false,
          error: `Duitku menjawab HTTP ${response.status}. Status lokal tidak diubah.`,
          duitku_status_code: duitku.statusCode ?? null,
          duitku_status_message: duitku.statusMessage ?? null,
        }, 502);
      }
    } catch (error) {
      console.error("Rekonsiliasi: inquiry Duitku gagal:", error instanceof Error ? error.message : "unknown");
      await audit({ hasil: "duitku_tidak_terjangkau" });
      return jsonResponse(
        { success: false, error: "Tidak dapat menghubungi Duitku. Status lokal tidak diubah." },
        502,
      );
    }

    const statusCode = String(duitku.statusCode ?? "");
    const statusMessage = String(duitku.statusMessage ?? "");
    const reference = typeof duitku.reference === "string" ? duitku.reference : null;
    const duitkuAmount = Number(duitku.amount);
    const localStatus = String(transaction.status || "").toLowerCase();

    // LUNAS di Duitku -> terapkan lewat jalur aktivasi resmi.
    if (statusCode === "00") {
      if (!Number.isFinite(duitkuAmount) || duitkuAmount !== Number(transaction.amount)) {
        await audit({
          hasil: "nominal_tidak_cocok",
          duitku_amount: duitku.amount ?? null,
          local_amount: Number(transaction.amount),
        });
        return jsonResponse({
          success: false,
          error: "Nominal Duitku tidak sama dengan transaksi lokal. Tidak diterapkan, periksa manual.",
          duitku_status_code: statusCode,
          duitku_status_message: statusMessage,
        }, 409);
      }

      const { data: result, error: rpcError } = await adminClient.rpc(
        "admin_reconcile_duitku_payment",
        {
          p_invoice_number: merchantOrderId,
          p_reference: reference,
          p_amount: duitkuAmount,
          p_payment_method: transaction.payment_method,
          p_raw_response: duitku,
          p_actor_id: authData.user.id,
          p_actor_email: profile.email ?? authData.user.email ?? null,
        },
      );
      if (rpcError) {
        console.error("Rekonsiliasi: RPC gagal:", rpcError.message);
        await audit({ hasil: "rpc_gagal", error: rpcError.message });
        return jsonResponse({
          success: false,
          error: `Duitku menyatakan lunas tetapi penerapan gagal: ${rpcError.message}`,
          duitku_status_code: statusCode,
          duitku_status_message: statusMessage,
        }, 500);
      }

      await sendReceiptBestEffort(supabaseUrl, serviceRoleKey, merchantOrderId);
      await notifyTransactionSuccessBestEffort(adminClient, supabaseUrl, merchantOrderId);

      return jsonResponse({
        success: true,
        outcome: "paid",
        message: result?.already_processed
          ? "Duitku menyatakan lunas dan transaksi ini sudah tercatat lunas sebelumnya."
          : "Duitku menyatakan lunas. Premium siswa sudah diaktifkan lewat jalur resmi.",
        duitku_status_code: statusCode,
        duitku_status_message: statusMessage,
        reference,
        local_status: "settlement",
      });
    }

    // Masih pending di Duitku -> jangan ubah apa pun.
    if (statusCode === "01") {
      await audit({ hasil: "masih_pending", duitku_status_code: statusCode, local_status: localStatus });
      return jsonResponse({
        success: true,
        outcome: "pending",
        message: "Duitku menyatakan pembayaran masih menunggu. Status lokal tidak diubah.",
        duitku_status_code: statusCode,
        duitku_status_message: statusMessage,
        reference,
        local_status: localStatus,
      });
    }

    // Gagal/kedaluwarsa di Duitku -> samakan lokal bila masih pending.
    let localUpdated = false;
    if (localStatus === "pending" && !transaction.paid_at) {
      const { error: updateError } = await adminClient
        .from("transactions")
        .update({ status: "expire" })
        .eq("invoice_number", merchantOrderId)
        .eq("payment_provider", "duitku")
        .eq("status", "pending")
        .is("paid_at", null);
      if (!updateError) {
        await adminClient
          .from("payment_transactions")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("merchant_order_id", merchantOrderId)
          .eq("status", "pending");
        localUpdated = true;
      } else {
        console.error("Rekonsiliasi: update expire gagal:", updateError.message);
      }
    }

    await audit({
      hasil: "gagal_atau_kedaluwarsa",
      duitku_status_code: statusCode,
      duitku_status_message: statusMessage,
      local_status_sebelum: localStatus,
      local_updated: localUpdated,
    });

    return jsonResponse({
      success: true,
      outcome: "failed_or_expired",
      message: localUpdated
        ? "Duitku menyatakan transaksi gagal/kedaluwarsa. Status lokal disamakan menjadi kedaluwarsa."
        : "Duitku menyatakan transaksi gagal/kedaluwarsa. Status lokal tidak diubah karena sudah bukan pending.",
      duitku_status_code: statusCode,
      duitku_status_message: statusMessage,
      reference,
      local_status: localUpdated ? "expire" : localStatus,
    });
  } catch (error) {
    console.error(
      "Admin check payment error:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return jsonResponse(
      { success: false, error: "Terjadi kesalahan saat memeriksa pembayaran." },
      500,
    );
  }
});
