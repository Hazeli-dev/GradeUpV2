import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { success: false, error: "Method tidak diizinkan." },
      405,
    );
  }

  try {
    const authorization = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!authorization || !supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse(
        { success: false, error: "Konfigurasi autentikasi tidak tersedia." },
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
      return jsonResponse(
        { success: false, error: "Sesi login tidak valid." },
        401,
      );
    }

    const body = await req.json().catch(() => null);
    const merchantOrderId = body?.merchant_order_id;

    if (
      typeof merchantOrderId !== "string" ||
      !/^PREM-[0-9]{10,16}-[a-f0-9]{8}$/.test(merchantOrderId)
    ) {
      return jsonResponse(
        { success: false, error: "Nomor transaksi Duitku tidak valid." },
        400,
      );
    }

    // Hanya transaksi milik pengguna yang sedang login yang dapat dibaca.
    const { data: transaction, error: transactionError } = await adminClient
      .from("transactions")
      .select(
        "invoice_number, status, amount, payment_method, provider_transaction_id, paid_at, expired_at",
      )
      .eq("invoice_number", merchantOrderId)
      .eq("user_id", authData.user.id)
      .eq("payment_provider", "duitku")
      .maybeSingle();

    if (transactionError) {
      console.error("Duitku transaction lookup failed:", transactionError.message);
      return jsonResponse(
        { success: false, error: "Gagal membaca status transaksi." },
        500,
      );
    }

    if (!transaction) {
      return jsonResponse(
        { success: false, error: "Transaksi tidak ditemukan." },
        404,
      );
    }

    const rawStatus = String(transaction.status || "").toLowerCase();
    const paid =
      Boolean(transaction.paid_at) ||
      ["settlement", "success", "paid", "completed"].includes(rawStatus);

    let databaseStatus = rawStatus;
    if (paid) databaseStatus = "settlement";
    else if (["expired", "expire", "cancelled", "canceled"].includes(rawStatus)) {
      databaseStatus = "expire";
    } else if (["failed", "failure", "deny"].includes(rawStatus)) {
      databaseStatus = "failed";
    }

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("plan, is_premium, premium_until")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Premium status lookup failed:", profileError.message);
      return jsonResponse(
        { success: false, error: "Gagal memeriksa status Premium." },
        500,
      );
    }

    const premiumUntil = profile?.premium_until ?? null;
    const premiumActive =
      profile?.plan === "Premium" &&
      profile?.is_premium === true &&
      premiumUntil !== null &&
      new Date(premiumUntil).getTime() > Date.now();

    const message = paid
      ? premiumActive
        ? "Pembayaran berhasil diverifikasi dan Premium sudah aktif."
        : "Pembayaran sudah tercatat. Aktivasi Premium perlu diperiksa oleh administrator."
      : databaseStatus === "pending"
        ? "Pembayaran masih menunggu konfirmasi Duitku."
        : databaseStatus === "failed" || databaseStatus === "expire"
          ? "Transaksi gagal atau sudah kedaluwarsa."
          : "Status transaksi berhasil dibaca.";

    return jsonResponse({
      success: true,
      order_id: transaction.invoice_number,
      merchant_order_id: transaction.invoice_number,
      database_status: databaseStatus,
      payment_method: transaction.payment_method,
      amount: Number(transaction.amount),
      reference: transaction.provider_transaction_id,
      paid,
      paid_at: transaction.paid_at,
      expired_at: transaction.expired_at,
      premium_active: premiumActive,
      premium_until: premiumUntil,
      message,
    });
  } catch (error) {
    console.error(
      "Check Duitku payment status error:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return jsonResponse(
      { success: false, error: "Terjadi kesalahan saat memeriksa pembayaran." },
      500,
    );
  }
});
